# Technical Context - Personal Journal MVP

## Technology Stack

### Frontend Technologies

* **React 18.2.0**: Modern React with hooks and concurrent features

* **TypeScript 5.0+**: Static typing for better development experience

* **Vite 4.0+**: Fast build tool and development server

* **Tailwind CSS 3.0+**: Utility-first CSS framework for responsive design

* **React Router DOM 6.0+**: Client-side routing and navigation

### Backend Services (Supabase)

* **PostgreSQL**: Relational database with advanced features

* **Supabase Auth**: Authentication and user management

* **Row Level Security (RLS)**: Database-level security policies

* **Supabase Client SDK**: JavaScript client for database operations

### Browser APIs

* **Web Speech API**: Voice-to-text functionality

* **Local Storage**: Client-side data persistence for preferences

* **Fetch API**: HTTP requests to Supabase

### Development Tools

* **Node.js 18+**: JavaScript runtime environment

* **npm**: Package manager

* **ESLint**: Code linting and style enforcement

* **Prettier**: Code formatting

* **Git**: Version control

## Development Environment Setup

### Prerequisites

```bash
# Required software versions
Node.js: 18.0.0 or higher
npm: 9.0.0 or higher
Git: 2.30.0 or higher
```

### Environment Configuration

```bash
# Required environment variables
VITE_SUPABASE_URL=your_supabase_project_url
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
```

### Local Development

```bash
# Start development server
npm run dev
# Server runs at: http://localhost:5173/

# Build for production
npm run build

# Preview production build
npm run preview
```

## Project Structure

```
src/
├── components/          # Reusable UI components
│   ├── Auth/           # Authentication components
│   ├── Journal/        # Journal-related components
│   └── VoiceInput/     # Voice input functionality
├── contexts/           # React contexts
│   └── AuthContext.tsx # Authentication state management
├── types/              # TypeScript type definitions
│   └── index.ts        # Shared types
├── lib/                # Utility libraries
│   └── supabase.ts     # Supabase client configuration
├── App.tsx             # Main application component
└── main.tsx            # Application entry point

supabase/
├── migrations/         # Database migration files
│   ├── create_journal_entries.sql
│   └── add_topics_functionality.sql
└── config.toml         # Supabase configuration

.trae/
└── documents/          # Project documentation
    ├── memory-bank/    # Memory bank files
    └── *.md           # PRD and technical docs
```

## Database Schema

### Core Tables

```sql
-- User journal entries
journal_entries (
  id UUID PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id),
  entry_date DATE NOT NULL,
  title VARCHAR(200),
  content TEXT,
  mood VARCHAR(50),
  accomplishment TEXT,
  challenge TEXT,
  gratitude TEXT,
  weekly_goal TEXT,
  habit_notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE,
  updated_at TIMESTAMP WITH TIME ZONE
);

-- Topic management
topics (
  id UUID PRIMARY KEY,
  name VARCHAR(50) UNIQUE NOT NULL,
  user_id UUID REFERENCES auth.users(id),
  created_at TIMESTAMP WITH TIME ZONE
);

-- Many-to-many relationship for entry topics
journal_entry_topics (
  journal_entry_id UUID REFERENCES journal_entries(id),
  topic_id UUID REFERENCES topics(id),
  PRIMARY KEY (journal_entry_id, topic_id)
);
```

### Security Policies (RLS)

```sql
-- Example RLS policy
CREATE POLICY "Users can only access their own entries" 
ON journal_entries 
FOR ALL 
USING (auth.uid() = user_id);
```

## Technical Constraints

### Browser Compatibility

* **Modern Browsers**: Chrome 90+, Firefox 88+, Safari 14+, Edge 90+

* **Web Speech API**: Limited to Chromium-based browsers for voice input

* **JavaScript**: ES2020+ features required

* **CSS**: CSS Grid and Flexbox support required

### Performance Requirements

* **Page Load Time**: < 2 seconds on 3G connection

* **Time to Interactive**: < 3 seconds

* **Bundle Size**: < 500KB gzipped

* **Database Queries**: < 100ms response time

### Security Constraints

* **Authentication**: Supabase Auth only, no custom auth

* **Data Access**: Row Level Security enforced at database level

* **API Keys**: Environment variables only, no hardcoded secrets

* **HTTPS**: Required for production deployment

### Scalability Considerations

* **Database**: PostgreSQL with connection pooling

* **Frontend**: Static site generation for optimal performance

* **CDN**: Asset delivery through CDN for global performance

* **Caching**: Browser caching for static assets

## Dependencies

### Production Dependencies

```json
{
  "@supabase/supabase-js": "^2.38.0",
  "react": "^18.2.0",
  "react-dom": "^18.2.0",
  "react-router-dom": "^6.8.0"
}
```

### Development Dependencies

```json
{
  "@types/react": "^18.2.0",
  "@types/react-dom": "^18.2.0",
  "@vitejs/plugin-react": "^4.0.0",
  "autoprefixer": "^10.4.14",
  "postcss": "^8.4.24",
  "tailwindcss": "^3.3.0",
  "typescript": "^5.0.2",
  "vite": "^4.4.5"
}
```

## Configuration Files

### Vite Configuration

```typescript
// vite.config.ts
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    host: true
  }
})
```

### Tailwind Configuration

```javascript
// tailwind.config.js
module.exports = {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        primary: '#3B82F6',
        secondary: '#10B981'
      }
    }
  }
}
```

### TypeScript Configuration

```json
{
  "compilerOptions": {
    "target": "ES2020",
    "lib": ["ES2020", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "skipLibCheck": true,
    "moduleResolution": "bundler",
    "allowImportingTsExtensions": true,
    "resolveJsonModule": true,
    "isolatedModules": true,
    "noEmit": true,
    "jsx": "react-jsx",
    "strict": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "noFallthroughCasesInSwitch": true
  }
}
```

## Deployment Considerations

### Build Process

1. **Type Checking**: TypeScript compilation
2. **Bundling**: Vite production build
3. **Asset Optimization**: Minification and compression
4. **Environment Variables**: Production environment configuration

### Hosting Requirements

* **Static Hosting**: Supports SPA routing (Vercel, Netlify, etc.)

* **HTTPS**: SSL certificate required

* **Environment Variables**: Secure environment variable management

* **CDN**: Global content delivery network

### Monitoring and Analytics

* **Error Tracking**: Integration with error monitoring service

* **Performance Monitoring**: Core Web Vitals tracking

* **User Analytics**: Privacy-compliant usage analytics

* **Uptime Monitoring**: Service availability tracking

## Development Workflow

### Code Quality

* **Linting**: ESLint with React and TypeScript rules

* **Formatting**: Prettier for consistent code style

* **Type Checking**: TypeScript strict mode enabled

* **Git Hooks**: Pre-commit hooks for quality checks

### Testing Strategy

* **Unit Tests**: Component and utility function testing

* **Integration Tests**: Database operation testing

* **E2E Tests**: Critical user journey testing

* **Manual Testing**: Cross-browser compatibility testing

### Version Control

* **Git Flow**: Feature branches with pull request reviews

* **Commit Messages**: Conventional commit format

* **Branch Protection**: Main branch protection rules

* **Release Tags**: Semantic versioning for releases

