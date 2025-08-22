# System Patterns - Personal Journal MVP

## Architecture Overview

The Personal Journal MVP follows a **Client-Server with Backend-as-a-Service** pattern, leveraging Supabase for all backend functionality while maintaining a clean separation of concerns in the React frontend.

```mermaid
graph TD
    A[User Browser] --> B[React Frontend Application]
    B --> C[Supabase SDK]
    C --> D[Supabase Service]

    subgraph "Frontend Layer"
        B
        E[Authentication Context]
        F[Voice Input Handler]
        G[Journal Components]
    end

    subgraph "Service Layer (Provided by Supabase)"
        D
        H[PostgreSQL Database]
        I[Authentication Service]
        J[Row Level Security]
    end
```

## Key Technical Decisions

### 1. "Supabase-First" Architecture
**Decision**: Use Supabase for all backend services instead of building custom backend
**Rationale**: 
- Reduces development complexity and time-to-market
- Provides built-in authentication, database, and security features
- Eliminates need for server infrastructure management
- Built-in Row Level Security for data protection

**Implementation Pattern**:
```typescript
// Single Supabase client instance
const supabase = createClient(url, anonKey)

// Direct database operations from frontend
const { data, error } = await supabase
  .from('journal_entries')
  .insert(entryData)
```

### 2. "Authentication Context" Pattern
**Decision**: Centralized authentication state management using React Context
**Rationale**:
- Single source of truth for user authentication state
- Automatic session management across components
- Clean separation of auth logic from UI components

**Implementation Pattern**:
```typescript
// AuthContext provides user state globally
const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null)
  // Session management logic
  return <AuthContext.Provider value={{ user }}>
}
```

### 3. "Protected Route" Security Pattern
**Decision**: Route-level authentication checks
**Rationale**:
- Prevents unauthorized access to journal functionality
- Automatic redirection to login for unauthenticated users
- Clean separation between public and private routes

**Implementation Pattern**:
```typescript
// Protected route wrapper
const ProtectedRoute = ({ children }) => {
  const { user } = useAuth()
  return user ? children : <Navigate to="/login" />
}
```

### 4. "Voice-First Input" Enhancement Pattern
**Decision**: Web Speech API integration as progressive enhancement
**Rationale**:
- Enhances accessibility without breaking core functionality
- Graceful degradation for unsupported browsers
- Natural voice-to-text workflow

**Implementation Pattern**:
```typescript
// Voice input as optional enhancement
const useVoiceInput = () => {
  const [isSupported] = useState('webkitSpeechRecognition' in window)
  // Voice recognition logic with fallback
}
```

### 5. "Topic Tagging" Normalization Pattern
**Decision**: Separate topics table with many-to-many relationship
**Rationale**:
- Prevents data duplication
- Enables topic reuse and consistency
- Supports future analytics and filtering features

**Database Pattern**:
```sql
-- Normalized topic structure
CREATE TABLE topics (
  id UUID PRIMARY KEY,
  name VARCHAR(50) UNIQUE,
  user_id UUID REFERENCES auth.users(id)
);

CREATE TABLE journal_entry_topics (
  journal_entry_id UUID REFERENCES journal_entries(id),
  topic_id UUID REFERENCES topics(id),
  PRIMARY KEY (journal_entry_id, topic_id)
);
```

## Component Architecture Patterns

### 1. "Container-Presenter" Pattern
**Usage**: Separation of data logic from UI rendering
**Example**: Journal component handles data operations, UI components handle presentation

### 2. "Custom Hooks" Pattern
**Usage**: Reusable stateful logic extraction
**Examples**: 
- `useAuth()` for authentication state
- `useVoiceInput()` for speech recognition
- `useJournalEntry()` for entry management

### 3. "Controlled Components" Pattern
**Usage**: Form state management with React state
**Rationale**: Predictable form behavior, easy validation, voice input integration

## Data Flow Patterns

### 1. "Optimistic Updates" Pattern
**Usage**: Immediate UI updates before server confirmation
**Implementation**: Update local state immediately, handle errors gracefully

### 2. "Real-time Sync" Pattern
**Usage**: Supabase real-time subscriptions for data consistency
**Future Enhancement**: Live updates when data changes

## Security Patterns

### 1. "Row Level Security (RLS)" Pattern
**Implementation**: Database-level user data isolation
```sql
-- RLS policy example
CREATE POLICY "Users can only see their own entries" 
ON journal_entries FOR SELECT 
USING (auth.uid() = user_id);
```

### 2. "Client-Side Validation + Server Constraints" Pattern
**Implementation**: Dual-layer validation for security and UX
- Client-side: Immediate feedback, better UX
- Server-side: Security enforcement, data integrity

### 3. "Environment-Based Configuration" Pattern
**Implementation**: Sensitive data in environment variables
```typescript
// Configuration pattern
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY
```

## Performance Patterns

### 1. "Lazy Loading" Pattern
**Usage**: Code splitting for route-based components
**Implementation**: React.lazy() for non-critical routes

### 2. "Debounced Input" Pattern
**Usage**: Voice input processing and search functionality
**Rationale**: Reduces API calls, improves performance

### 3. "Memoization" Pattern
**Usage**: React.memo and useMemo for expensive computations
**Application**: Topic filtering, entry processing

## Error Handling Patterns

### 1. "Graceful Degradation" Pattern
**Usage**: Feature availability based on browser capabilities
**Example**: Voice input falls back to text input

### 2. "User-Friendly Error Messages" Pattern
**Implementation**: Convert technical errors to actionable user messages
```typescript
const handleError = (error) => {
  const userMessage = error.code === 'auth/invalid-email' 
    ? 'Please enter a valid email address'
    : 'Something went wrong. Please try again.'
}
```

### 3. "Retry Logic" Pattern
**Usage**: Automatic retry for transient failures
**Application**: Network requests, voice recognition

## Development Patterns

### 1. "TypeScript-First" Pattern
**Usage**: Strong typing throughout the application
**Benefits**: Better IDE support, fewer runtime errors, self-documenting code

### 2. "Component Co-location" Pattern
**Usage**: Related files grouped together
**Structure**: Components, hooks, and types in same directory

### 3. "Configuration as Code" Pattern
**Usage**: Tailwind config, Vite config, TypeScript config
**Benefits**: Version controlled, reproducible builds

These patterns form the foundation of our system architecture and guide all technical decisions in the Personal Journal MVP.