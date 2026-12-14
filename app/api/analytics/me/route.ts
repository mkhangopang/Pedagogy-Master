import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient, getSupabaseServerClient, isSupabaseConfigured } from '../../../../lib/supabase';
import { getToolDisplayName } from '../../../../lib/ai/tool-router';
import { getSynthesizer } from '../../../../lib/ai/synthesizer-core';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const authHeader = req.headers.get('Authorization');
    const token = authHeader?.replace(/^Bearer\s+/i, '').trim();
    if (!token || token === 'undefined' || token.length < 10) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
    }

    const userSupabase = getSupabaseServerClient(token);
    const {
      data: { user },
      error: authErr,
    } = await userSupabase.auth.getUser(token);

    if (authErr || !user) {
      return NextResponse.json({ error: 'Invalid session' }, { status: 401 });
    }

    const now = new Date();
    const thirtyDaysAgoIso = new Date(now.getTime() - 30 * 86400_000).toISOString();
    const sevenDaysAgoMs = now.getTime() - 7 * 86400_000;

    const dailyMap: Record<
      string,
      { date: string; label: string; syntheses: number; translations: number }
    > = {};
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now.getTime() - i * 86400_000);
      const iso = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString('en-US', { weekday: 'short' });
      dailyMap[iso] = { date: iso, label, syntheses: 0, translations: 0 };
    }

    const [signalsRes, progressRes] = await Promise.all([
      userSupabase
        .from('improvement_signals')
        .select('signal_type, signal_data, tool_type, created_at')
        .eq('user_id', user.id)
        .gte('created_at', thirtyDaysAgoIso)
        .order('created_at', { ascending: false })
        .limit(500),
      userSupabase
        .from('teacher_progress')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', user.id)
        .eq('status', 'completed'),
    ]);

    const signals = Array.isArray(signalsRes.data) ? signalsRes.data : [];
    const slosCompleted = typeof progressRes.count === 'number' ? progressRes.count : 0;

    let syntheses30d = 0;
    let syntheses7d = 0;
    let urduTranslations = 0;
    let sindhiTranslations = 0;
    let exports30d = 0;
    let sectionEdits30d = 0;
    let sectionRegens30d = 0;
    let teachabilityFixes30d = 0;
    let mappingEdits30d = 0;
    const toolCounts: Record<string, number> = {};

    for (const s of signals) {
      const dayKey = (s.created_at || '').slice(0, 10);
      const createdMs = Date.parse(s.created_at || '');

      if (s.signal_type === 'ai_quota_usage') {
        syntheses30d++;
        if (createdMs >= sevenDaysAgoMs) syntheses7d++;
        if (dailyMap[dayKey]) dailyMap[dayKey].syntheses++;
        const rawTool = String(s.tool_type || 'master_plan');
        toolCounts[rawTool] = (toolCounts[rawTool] || 0) + 1;
      } else if (s.signal_type === 'translation_usage') {
        const lang = s.signal_data?.targetLanguage;
        if (lang === 'ur') urduTranslations++;
        if (lang === 'sd') sindhiTranslations++;
        if (dailyMap[dayKey]) dailyMap[dayKey].translations++;
      } else if (s.signal_type === 'analytics:event') {
        const action = String(s.signal_data?.action || '');
        if (action === 'artifact_exported') exports30d++;
        else if (action === 'artifact_section_edited') sectionEdits30d++;
        else if (action === 'artifact_section_regenerated') sectionRegens30d++;
        else if (action === 'teachability_fix_applied') teachabilityFixes30d++;
        else if (action === 'alignment_mapping_edited') mappingEdits30d++;
      }
    }

    const translationsTotal = urduTranslations + sindhiTranslations;
    const estimatedHoursSaved = Math.round(
      ((syntheses30d * 30 + translationsTotal * 15) / 60) * 10
    ) / 10;

    // Optional share_cards impact metrics (best-effort; share_cards is managed via service role)
    let sharedPlansCount = 0;
    let sharedViewsTotal = 0;
    let sharedClonesTotal = 0;
    if (isSupabaseConfigured() && process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()) {
      try {
        const admin = getSupabaseAdminClient();
        const { data: shares } = await admin
          .from('share_cards')
          .select('view_count, signup_conversions')
          .eq('user_id', user.id)
          .limit(100);
        if (Array.isArray(shares)) {
          sharedPlansCount = shares.length;
          for (const sh of shares) {
            sharedViewsTotal += Number(sh.view_count || 0);
            sharedClonesTotal += Number(sh.signup_conversions || 0);
          }
        }
      } catch {
        // Ignore if share_cards schema differs
      }
    }

    const toolBreakdown = Object.entries(toolCounts)
      .map(([tool, count]) => ({
        tool,
        label: getToolDisplayName(tool),
        count,
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);

    const gridTelemetry = getSynthesizer().getGridTelemetry();
    const activeProviders = gridTelemetry.providers.filter((p: { status: string }) => p.status === 'active').length;

    return NextResponse.json({
      syntheses7d,
      syntheses30d,
      translations: {
        total: translationsTotal,
        urdu: urduTranslations,
        sindhi: sindhiTranslations,
      },
      slosCompleted,
      estimatedHoursSaved,
      shares: {
        count: sharedPlansCount,
        views: sharedViewsTotal,
        clones: sharedClonesTotal,
      },
      qualityMetrics: {
        exports30d,
        sectionEdits30d,
        sectionRegens30d,
        teachabilityFixes30d,
        mappingEdits30d,
      },
      toolBreakdown,
      dailyActivity: Object.values(dailyMap),
      aiGrid: {
        activeProviders,
        totalProviders: gridTelemetry.providers.length,
        cacheHits: gridTelemetry.cacheHits,
        estimatedTokensSaved: gridTelemetry.estimatedTokensSaved,
      },
    });
  } catch (err: any) {
    console.error('[Personal Analytics GET] Error:', err);
    return NextResponse.json(
      { error: 'Failed to load educator analytics' },
      { status: 500 }
    );
  }
}
