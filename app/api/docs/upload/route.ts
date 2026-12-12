import { NextRequest, NextResponse } from 'next/server';
import { supabase as anonClient, getSupabaseServerClient, isSupabaseConfigured } from '../../../../lib/supabase';
import { r2Client, R2_BUCKET, isR2Configured } from '../../../../lib/r2';
import { PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

export const runtime = 'nodejs'; 
export const dynamic = 'force-dynamic';

export async function OPTIONS() {
  return NextResponse.json({ storageActive: isR2Configured() });
}

/**
 * PRODUCTION UPLOAD GATEWAY (v136.5)
 * Fix: Lean header generation to ensure R2 PutObject stability across all regions.
 */
export async function POST(req: NextRequest) {
  try {
    if (!isSupabaseConfigured()) {
      return NextResponse.json({ 
        error: 'Institutional Infrastructure Node Missing (Supabase Keys). Please contact the Grid Admin.' 
      }, { status: 503 });
    }
    const authHeader = req.headers.get('Authorization');
    const token = authHeader?.split(' ')[1];
    if (!token) return NextResponse.json({ error: 'Auth Required' }, { status: 401 });

    const { data: { user }, error: authError } = await anonClient.auth.getUser(token).catch(err => ({ data: { user: null }, error: err }));
    
    if (authError || !user) {
      console.error("❌ [Upload Auth Failure]:", authError);
      return NextResponse.json({ error: 'Identity node validation failed. Please sign in again.' }, { status: 401 });
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid JSON request body' }, { status: 400 });
    }

    const rawName = body.name;
    const rawContentType = body.contentType;
    const rawExtractedText = body.extractedText;
    const rawPageCount = body.pageCount;

    if (typeof rawName !== 'string' || typeof rawContentType !== 'string' || !rawName.trim() || !rawContentType.trim()) {
      return NextResponse.json({ error: 'Document name and contentType must be non-empty strings' }, { status: 400 });
    }

    const ALLOWED_MIME_TYPES = new Set([
      'application/pdf',
      'text/plain',
      'text/markdown',
      'text/csv',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/msword',
    ]);
    const normalizedContentType = rawContentType.split(';')[0].trim().toLowerCase();
    if (!ALLOWED_MIME_TYPES.has(normalizedContentType)) {
      return NextResponse.json({ error: 'Unsupported document type. Supported: PDF, TXT, Markdown, DOCX.' }, { status: 400 });
    }

    const extractedText = typeof rawExtractedText === 'string' ? rawExtractedText.slice(0, 2_500_000) : '';
    const pageCount = typeof rawPageCount === 'number' && Number.isFinite(rawPageCount) && rawPageCount > 0 ? Math.floor(rawPageCount) : 0;

    // Sanitize name to prevent XSS and invalid path characters
    const safeName = rawName.replace(/<[^>]*>/g, '').substring(0, 255).trim();
    if (!safeName) {
      return NextResponse.json({ error: 'Valid document name is required' }, { status: 400 });
    }
    const documentId = crypto.randomUUID();
    const cleanFileName = safeName.replace(/[^a-zA-Z0-9.-]/g, '_');

    const supabase = getSupabaseServerClient(token);
    const { data: profile } = await supabase.from('profiles').select('role, plan').eq('id', user.id).maybeSingle();
    const isFreePlan = (profile?.plan === 'free' || !profile?.plan) && profile?.role !== 'app_admin';

    if (isFreePlan) {
      const { count } = await supabase.from('documents').select('*', { count: 'exact', head: true }).eq('user_id', user.id);
      if (typeof count === 'number' && count >= 2) {
        return NextResponse.json({
          error: 'Free plan is restricted to 2 permanent curriculum documents. Upgrade to Pro to manage up to 500 documents.'
        }, { status: 429 });
      }

      const estimatedPages = Math.ceil(extractedText.length / 2500);
      if (estimatedPages > 100 || pageCount > 100) {
        return NextResponse.json({
          error: 'Free plan documents are limited to up to 100 pages each. Upgrade to Pro for 1000+ pages.'
        }, { status: 400 });
      }
    }

    let uploadUrl = null;
    let r2Key = null;

    if (isR2Configured() && r2Client) {
      r2Key = `raw/${user.id}/${documentId}/${cleanFileName}`;
      const command = new PutObjectCommand({
        Bucket: R2_BUCKET,
        Key: r2Key,
        ContentType: normalizedContentType,
      });
      uploadUrl = await getSignedUrl(r2Client, command, { expiresIn: 900 });
    } else {
      console.warn("R2 is not configured. Skipping binary upload pre-signed URL generation.");
    }

    // De-select old context
    await supabase.from('documents').update({ is_selected: false }).eq('user_id', user.id);

    const { data: docData, error: dbError } = await supabase.from('documents').insert({
      id: documentId,
      user_id: user.id,
      name: safeName,
      file_path: r2Key,
      status: 'pending',
      mime_type: normalizedContentType,
      subject: 'Detecting...',
      grade_level: 'Auto',
      is_selected: true,
      document_summary: 'Binary payload streaming...',
      rag_indexed: false,
      extracted_text: extractedText,
      is_approved: false,
      version: 1
    }).select().single();

    if (dbError) throw new Error(dbError.message);

    return NextResponse.json({ 
      success: true, 
      documentId: docData.id,
      uploadUrl: uploadUrl,
      r2Key: r2Key
    });

  } catch (error: any) {
    console.error("❌ [Upload Handshake Fault]:", error);
    return NextResponse.json({ error: 'Unable to prepare document upload right now.' }, { status: 500 });
  }
}