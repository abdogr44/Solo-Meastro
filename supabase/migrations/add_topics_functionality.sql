-- Create topics table
CREATE TABLE topics (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL UNIQUE,
    color VARCHAR(7) DEFAULT '#3B82F6', -- Default blue color for topics
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create junction table for many-to-many relationship
CREATE TABLE journal_entry_topics (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    journal_entry_id UUID REFERENCES journal_entries(id) ON DELETE CASCADE,
    topic_id UUID REFERENCES topics(id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(journal_entry_id, topic_id)
);

-- Create indexes for better performance
CREATE INDEX idx_topics_name ON topics(name);
CREATE INDEX idx_journal_entry_topics_entry_id ON journal_entry_topics(journal_entry_id);
CREATE INDEX idx_journal_entry_topics_topic_id ON journal_entry_topics(topic_id);

-- Enable Row Level Security
ALTER TABLE topics ENABLE ROW LEVEL SECURITY;
ALTER TABLE journal_entry_topics ENABLE ROW LEVEL SECURITY;

-- Create RLS policies for topics table
CREATE POLICY "Users can view all topics" ON topics
    FOR SELECT USING (true);

CREATE POLICY "Users can create topics" ON topics
    FOR INSERT WITH CHECK (true);

CREATE POLICY "Users can update topics" ON topics
    FOR UPDATE USING (true);

-- Create RLS policies for journal_entry_topics table
CREATE POLICY "Users can view their own entry topics" ON journal_entry_topics
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM journal_entries 
            WHERE journal_entries.id = journal_entry_topics.journal_entry_id 
            AND journal_entries.user_id = auth.uid()
        )
    );

CREATE POLICY "Users can insert their own entry topics" ON journal_entry_topics
    FOR INSERT WITH CHECK (
        EXISTS (
            SELECT 1 FROM journal_entries 
            WHERE journal_entries.id = journal_entry_topics.journal_entry_id 
            AND journal_entries.user_id = auth.uid()
        )
    );

CREATE POLICY "Users can delete their own entry topics" ON journal_entry_topics
    FOR DELETE USING (
        EXISTS (
            SELECT 1 FROM journal_entries 
            WHERE journal_entries.id = journal_entry_topics.journal_entry_id 
            AND journal_entries.user_id = auth.uid()
        )
    );

-- Grant permissions
GRANT SELECT, INSERT, UPDATE ON topics TO anon;
GRANT ALL PRIVILEGES ON topics TO authenticated;

GRANT SELECT, INSERT, DELETE ON journal_entry_topics TO anon;
GRANT ALL PRIVILEGES ON journal_entry_topics TO authenticated;

-- Create updated_at trigger for topics
CREATE TRIGGER update_topics_updated_at
    BEFORE UPDATE ON topics
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Insert some default topics
INSERT INTO topics (name, color) VALUES 
    ('Work', '#EF4444'),
    ('Personal', '#10B981'),
    ('Health', '#F59E0B'),
    ('Learning', '#8B5CF6'),
    ('Travel', '#06B6D4');