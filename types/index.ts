// Database types for Supabase tables

export interface User {
  id: string;
  email: string;
  created_at: string;
}

export interface PhotoSet {
  id: string;
  user_id: string;
  status: 'pending' | 'uploaded' | 'analyzing' | 'completed' | 'failed';
  retention_policy: 'ephemeral' | 'tracking';
  created_at: string;
  updated_at: string;
}

export interface Photo {
  id: string;
  photo_set_id: string;
  user_id: string;
  angle: 'front' | 'side' | 'back';
  storage_path: string;
  created_at: string;
}

export interface AnalysisResults {
  id: string;
  photo_set_id: string;
  user_id: string;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  result_json: BodyAnalysisResult | null;
  created_at: string;
  completed_at: string | null;
}

// Body analysis result structure
export interface BodyAnalysisResult {
  measurements: BodyMeasurements;
  proportions: BodyProportions;
  bodyShape: BodyShapeClassification;
  confidence: ConfidenceScores;
  recommendations: string[];
}

export interface BodyMeasurements {
  shoulderWidth: number | null;    // estimated in relative units
  hipWidth: number | null;
  waistWidth: number | null;
  torsoLength: number | null;
  legLength: number | null;
}

export interface BodyProportions {
  shoulderToHipRatio: number | null;
  waistToHipRatio: number | null;
  torsoToLegRatio: number | null;
}

export interface BodyShapeClassification {
  primary: BodyShapeType;
  secondary: BodyShapeType | null;
  description: string;
}

// Inclusive body shape types based on proportions
export type BodyShapeType =
  | 'rectangle'      // Balanced shoulders and hips, less defined waist
  | 'triangle'       // Hips wider than shoulders
  | 'inverted_triangle'  // Shoulders wider than hips
  | 'hourglass'      // Balanced shoulders/hips with defined waist
  | 'oval'           // Fuller midsection
  | 'diamond'        // Narrower shoulders/hips, wider midsection
  | 'athletic'       // Muscular/toned build
  | 'undefined';     // Could not determine

export interface ConfidenceScores {
  overall: number;      // 0-100
  measurements: number;
  proportions: number;
  classification: number;
}

// Photo capture state
export interface PhotoCapture {
  front: string | null;   // URI
  side: string | null;
  back: string | null;
}

// App navigation params
export type RootStackParamList = {
  '(auth)/login': undefined;
  '(tabs)': undefined;
  '(tabs)/index': undefined;
  '(tabs)/results': { photoSetId: string };
  '(tabs)/history': undefined;
  '(tabs)/profile': undefined;
};
