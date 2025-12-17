// Supabase Edge Function for Body Analysis
// Deploy with: supabase functions deploy analyze-body

import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface AnalysisRequest {
  photoSetId: string;
}

interface BodyAnalysisResult {
  measurements: {
    shoulderWidth: number | null;
    hipWidth: number | null;
    waistWidth: number | null;
    torsoLength: number | null;
    legLength: number | null;
  };
  proportions: {
    shoulderToHipRatio: number | null;
    waistToHipRatio: number | null;
    torsoToLegRatio: number | null;
  };
  bodyShape: {
    primary: string;
    secondary: string | null;
    description: string;
  };
  confidence: {
    overall: number;
    measurements: number;
    proportions: number;
    classification: number;
  };
  recommendations: string[];
}

serve(async (req) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );

    const { photoSetId } = (await req.json()) as AnalysisRequest;

    if (!photoSetId) {
      return new Response(
        JSON.stringify({ error: 'photoSetId is required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Update status to processing
    await supabaseClient
      .from('analysis_results')
      .update({ status: 'processing' })
      .eq('photo_set_id', photoSetId);

    await supabaseClient
      .from('photo_sets')
      .update({ status: 'analyzing' })
      .eq('id', photoSetId);

    // Get photos from storage
    const { data: photos, error: photosError } = await supabaseClient
      .from('photos')
      .select('*')
      .eq('photo_set_id', photoSetId);

    if (photosError || !photos || photos.length < 3) {
      throw new Error('Failed to get photos or incomplete photo set');
    }

    // TODO: Integrate with actual AI/ML service for body analysis
    // Options:
    // 1. OpenAI Vision API
    // 2. Google Cloud Vision + custom model
    // 3. AWS Rekognition + custom model
    // 4. MediaPipe body pose estimation
    //
    // For now, return a placeholder result

    // Simulate processing time
    await new Promise((resolve) => setTimeout(resolve, 2000));

    // Generate mock result (replace with actual AI analysis)
    const result: BodyAnalysisResult = {
      measurements: {
        shoulderWidth: 0.42,
        hipWidth: 0.38,
        waistWidth: 0.32,
        torsoLength: 0.45,
        legLength: 0.55,
      },
      proportions: {
        shoulderToHipRatio: 1.11,
        waistToHipRatio: 0.84,
        torsoToLegRatio: 0.82,
      },
      bodyShape: {
        primary: 'rectangle',
        secondary: null,
        description: 'Balanced proportions with shoulders and hips of similar width.',
      },
      confidence: {
        overall: 78,
        measurements: 82,
        proportions: 80,
        classification: 72,
      },
      recommendations: [
        'Structured blazers and jackets can add definition to your silhouette',
        'Belted styles can help create waist definition',
        'A-line skirts and dresses complement your balanced frame',
        'V-necklines draw the eye and create vertical lines',
      ],
    };

    // Save results
    const { error: updateError } = await supabaseClient
      .from('analysis_results')
      .update({
        status: 'completed',
        result_json: result,
        completed_at: new Date().toISOString(),
      })
      .eq('photo_set_id', photoSetId);

    if (updateError) {
      throw updateError;
    }

    // Update photo set status
    await supabaseClient
      .from('photo_sets')
      .update({ status: 'completed' })
      .eq('id', photoSetId);

    // Handle ephemeral retention policy
    const { data: photoSet } = await supabaseClient
      .from('photo_sets')
      .select('retention_policy, user_id')
      .eq('id', photoSetId)
      .single();

    if (photoSet?.retention_policy === 'ephemeral') {
      // Delete photos from storage
      const storagePaths = photos.map((p) => p.storage_path);
      await supabaseClient.storage.from('body-photos').remove(storagePaths);

      // Delete photo records
      await supabaseClient.from('photos').delete().eq('photo_set_id', photoSetId);
    }

    return new Response(
      JSON.stringify({ success: true, result }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    console.error('Analysis error:', error);

    // Try to update status to failed
    try {
      const supabaseClient = createClient(
        Deno.env.get('SUPABASE_URL') ?? '',
        Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
      );

      const { photoSetId } = await req.json();
      if (photoSetId) {
        await supabaseClient
          .from('analysis_results')
          .update({
            status: 'failed',
            error_message: error.message,
          })
          .eq('photo_set_id', photoSetId);

        await supabaseClient
          .from('photo_sets')
          .update({ status: 'failed' })
          .eq('id', photoSetId);
      }
    } catch {
      // Ignore secondary errors
    }

    return new Response(
      JSON.stringify({ error: error.message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
