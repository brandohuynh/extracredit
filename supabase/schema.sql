-- Supabase Database Schema for Body Analysis App
-- Run this in your Supabase SQL Editor to set up the required tables

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Photo Sets table
-- Stores metadata about each upload session (3 photos = 1 set)
CREATE TABLE IF NOT EXISTS photo_sets (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'uploaded', 'analyzing', 'completed', 'failed')),
    retention_policy TEXT NOT NULL DEFAULT 'ephemeral' CHECK (retention_policy IN ('ephemeral', 'tracking')),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Photos table
-- Stores individual photo references
CREATE TABLE IF NOT EXISTS photos (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    photo_set_id UUID NOT NULL REFERENCES photo_sets(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    angle TEXT NOT NULL CHECK (angle IN ('front', 'side', 'back')),
    storage_path TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Analysis Results table
-- Stores the AI analysis output
CREATE TABLE IF NOT EXISTS analysis_results (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    photo_set_id UUID NOT NULL REFERENCES photo_sets(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'completed', 'failed')),
    result_json JSONB,
    error_message TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    completed_at TIMESTAMP WITH TIME ZONE
);

-- Create indexes for common queries
CREATE INDEX IF NOT EXISTS idx_photo_sets_user_id ON photo_sets(user_id);
CREATE INDEX IF NOT EXISTS idx_photo_sets_status ON photo_sets(status);
CREATE INDEX IF NOT EXISTS idx_photos_photo_set_id ON photos(photo_set_id);
CREATE INDEX IF NOT EXISTS idx_analysis_results_photo_set_id ON analysis_results(photo_set_id);
CREATE INDEX IF NOT EXISTS idx_analysis_results_user_id ON analysis_results(user_id);

-- Row Level Security (RLS) Policies
-- Enable RLS on all tables
ALTER TABLE photo_sets ENABLE ROW LEVEL SECURITY;
ALTER TABLE photos ENABLE ROW LEVEL SECURITY;
ALTER TABLE analysis_results ENABLE ROW LEVEL SECURITY;

-- photo_sets policies
CREATE POLICY "Users can view their own photo sets"
    ON photo_sets FOR SELECT
    USING (auth.uid() = user_id);

CREATE POLICY "Users can create their own photo sets"
    ON photo_sets FOR INSERT
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own photo sets"
    ON photo_sets FOR UPDATE
    USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own photo sets"
    ON photo_sets FOR DELETE
    USING (auth.uid() = user_id);

-- photos policies
CREATE POLICY "Users can view their own photos"
    ON photos FOR SELECT
    USING (auth.uid() = user_id);

CREATE POLICY "Users can create their own photos"
    ON photos FOR INSERT
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete their own photos"
    ON photos FOR DELETE
    USING (auth.uid() = user_id);

-- analysis_results policies
CREATE POLICY "Users can view their own analysis results"
    ON analysis_results FOR SELECT
    USING (auth.uid() = user_id);

CREATE POLICY "Users can create their own analysis results"
    ON analysis_results FOR INSERT
    WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own analysis results"
    ON analysis_results FOR UPDATE
    USING (auth.uid() = user_id);

-- Storage bucket setup (run in Storage section of Supabase dashboard)
-- Create a bucket called 'body-photos' with the following policies:

-- Storage Policies for 'body-photos' bucket:
/*
-- Allow authenticated users to upload to their own folder
CREATE POLICY "Users can upload their own photos"
ON storage.objects FOR INSERT
WITH CHECK (
    bucket_id = 'body-photos'
    AND auth.uid()::text = (storage.foldername(name))[1]
);

-- Allow users to view their own photos
CREATE POLICY "Users can view their own photos"
ON storage.objects FOR SELECT
USING (
    bucket_id = 'body-photos'
    AND auth.uid()::text = (storage.foldername(name))[1]
);

-- Allow users to delete their own photos
CREATE POLICY "Users can delete their own photos"
ON storage.objects FOR DELETE
USING (
    bucket_id = 'body-photos'
    AND auth.uid()::text = (storage.foldername(name))[1]
);
*/

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger for photo_sets updated_at
CREATE TRIGGER update_photo_sets_updated_at
    BEFORE UPDATE ON photo_sets
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Optional: Function to clean up ephemeral photos after analysis
-- Call this from an Edge Function after analysis completes
CREATE OR REPLACE FUNCTION cleanup_ephemeral_photos(p_photo_set_id UUID)
RETURNS void AS $$
DECLARE
    v_retention_policy TEXT;
BEGIN
    SELECT retention_policy INTO v_retention_policy
    FROM photo_sets
    WHERE id = p_photo_set_id;

    IF v_retention_policy = 'ephemeral' THEN
        -- Delete photos from storage (handled by Edge Function)
        -- Delete photo records
        DELETE FROM photos WHERE photo_set_id = p_photo_set_id;
    END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
