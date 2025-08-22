# Personal Journal MVP - Technical Architecture Document

## 1. Architecture Design

```mermaid
graph TD
    A[User Browser] --> B[React Frontend Application]
    B --> C[Supabase SDK]
    C --> D[Supabase Service]
    B --> E[Web Speech API]
    
    subgraph "Frontend Layer"
        B
        E
    end
    
    subgraph "Service Layer (Provided by Supabase)"
        D
        F[Authentication]
        G[PostgreSQL Database]
        H[Real-time Subscriptions]
    end
    
    D --> F
    D --> G
    D --> H
```

## 2. Technology Description

* Frontend: React\@18 + tailwindcss\@3 + vite

* Backend: Supabase (Authentication + Database)

* Voice Input: Web Speech API (SpeechRecognition)

* Deployment: Vercel/Netlify (static hosting)

## 3. Route Definitions

| Route    | Purpose                                                           |
| -------- | ----------------------------------------------------------------- |
| /        | Home page, redirects to setup or login based on account existence |
| /setup   | First-time account setup page (shown only once)                   |
| /login   | User authentication page                                          |
| /journal | Main journaling interface (protected route)                       |

## 4. API Definitions

### 4.1 Core API

**Authentication (Supabase Auth)**

```
POST /auth/v1/signup
```

Request:

| Param Name | Param Type | isRequired | Description                   |
| ---------- | ---------- | ---------- | ----------------------------- |
| email      | string     | true       | User email (used as username) |
| password   | string     | true       | Master password               |

Response:

| Param Name | Param Type | Description                   |
| ---------- | ---------- | ----------------------------- |
| user       | object     | User object with id and email |
| session    | object     | Authentication session        |

**Login**

```
POST /auth/v1/token?grant_type=password
```

Request:

| Param Name | Param Type | isRequired | Description   |
| ---------- | ---------- | ---------- | ------------- |
| email      | string     | true       | User email    |
| password   | string     | true       | User password |

**Journal Entries (Supabase Database)**

```
POST /rest/v1/journal_entries
```

Request:

| Param Name     | Param Type | isRequired | Description           |
| -------------- | ---------- | ---------- | --------------------- |
| entry\_date    | date       | true       | Date of journal entry |
| title          | string     | true       | Entry title           |
| content        | text       | true       | Main journal content  |
| mood           | integer    | false      | Mood rating 1-10      |
| accomplishment | string     | false      | Key accomplishment    |
| challenge      | string     | false      | Main challenge        |
| gratitude      | string     | false      | Gratitude note        |
| weekly\_goal   | string     | false      | Weekly goal progress  |
| habit\_notes   | string     | false      | Habit tracker notes   |

## 5. Server Architecture Diagram

```mermaid
graph TD
    A[React Components] --> B[Supabase Client]
    B --> C[Authentication Service]
    B --> D[Database Service]
    
    subgraph "Frontend Architecture"
        E[App Component]
        F[Auth Components]
        G[Journal Components]
        H[Voice Input Hook]
    end
    
    E --> F
    E --> G
    G --> H
    
    subgraph "Supabase Services"
        C
        D
        I[Row Level Security]
    end
    
    D --> I
```

## 6. Data Model

### 6.1 Data Model Definition

```mermaid
erDiagram
    USERS ||--o{ JOURNAL_ENTRIES : creates
    
    USERS {
        uuid id PK
        string email
        timestamp created_at
        timestamp updated_at
    }
    
    JOURNAL_ENTRIES {
        uuid id PK
        uuid user_id FK
        date entry_date
        string title
        text content
        integer mood
        string accomplishment
        string challenge
        string gratitude
        string weekly_goal
        string habit_notes
        timestamp created_at
        timestamp updated_at
    }
```

### 6.2 Data Definition Language

**Users Table (handled by Supabase Auth)**

```sql
-- Users are automatically managed by Supabase Auth
-- auth.users table is created automatically
```

**Journal Entries Table**

```sql
-- Create journal_entries table
CREATE TABLE journal_entries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    entry_date DATE NOT NULL,
    title VARCHAR(255) NOT NULL,
    content TEXT NOT NULL,
    mood INTEGER CHECK (mood >= 1 AND mood <= 10),
    accomplishment TEXT,
    challenge TEXT,
    gratitude TEXT,
    weekly_goal TEXT,
    habit_notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for better performance
CREATE INDEX idx_journal_entries_user_id ON journal_entries(user_id);
CREATE INDEX idx_journal_entries_date ON journal_entries(entry_date DESC);
CREATE INDEX idx_journal_entries_created_at ON journal_entries(created_at DESC);

-- Enable Row Level Security
ALTER TABLE journal_entries ENABLE ROW LEVEL SECURITY;

-- Create RLS policies
CREATE POLICY "Users can view their own entries" ON journal_entries
    FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own entries" ON journal_entries
    FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own entries" ON journal_entries
    FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own entries" ON journal_entries
    FOR DELETE USING (auth.uid() = user_id);

-- Grant permissions
GRANT SELECT ON journal_entries TO anon;
GRANT ALL PRIVILEGES ON journal_entries TO authenticated;

-- Create updated_at trigger
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_journal_entries_updated_at
    BEFORE UPDATE ON journal_entries
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();
```

**Voice Input Implementation Notes:**

* Uses Web Speech API (SpeechRecognition interface)

* Requires HTTPS for production deployment

* Fallback handling for unsupported browsers

* Real-time transcription with interim results

* Language detection and configuration options

