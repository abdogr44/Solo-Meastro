# Personal Journal MVP 📝

A modern, feature-rich personal journaling application built with React, TypeScript, and Supabase. Transform your thoughts into insights with advanced analytics, voice-to-text capabilities, and comprehensive data management.

## ✨ Features

### Core Journaling
- **Rich Text Editor**: Create detailed journal entries with formatting support
- **Voice-to-Text**: Speak your thoughts and convert them to text automatically
- **Topic Management**: Organize entries with customizable topics and tags
- **Mood Tracking**: Track your emotional state with each entry

### Analytics & Insights
- **Interactive Dashboard**: Comprehensive analytics with charts and metrics
- **Mood Trends**: Visualize emotional patterns over time
- **Entry Statistics**: Track writing frequency and streaks
- **Topic Analysis**: Understand your most discussed themes

### Data Management
- **Export Capabilities**: Export entries to PDF or JSON formats
- **Advanced Search**: Find entries by content, date, or topics
- **Date Filtering**: Browse entries by custom date ranges
- **Entry History**: Navigate through your journaling journey

### User Experience
- **Responsive Design**: Optimized for desktop, tablet, and mobile
- **Real-time Updates**: Live data synchronization
- **Secure Authentication**: Protected with Supabase Auth
- **Dark/Light Theme**: Comfortable viewing in any environment

## 🚀 Quick Start

### Prerequisites
- Node.js 18+ 
- npm or pnpm
- Supabase account

### Installation

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd personal-journal-mvp
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Environment Setup**
   ```bash
   cp .env.example .env.local
   ```
   
   Update `.env.local` with your Supabase credentials:
   ```env
   VITE_SUPABASE_URL=your_supabase_url
   VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
   ```

4. **Database Setup**
   - Run the SQL migrations in `supabase/migrations/`
   - Ensure Row Level Security (RLS) is enabled
   - Grant appropriate permissions to `anon` and `authenticated` roles

5. **Start Development Server**
   ```bash
   npm run dev
   ```

## 🏗️ Tech Stack

- **Frontend**: React 18, TypeScript, Vite
- **Styling**: Tailwind CSS, Lucide Icons
- **Backend**: Supabase (Database, Auth, Real-time)
- **Charts**: Recharts
- **State Management**: Zustand
- **Routing**: React Router DOM
- **Export**: jsPDF, html2canvas

## 📁 Project Structure

```
src/
├── components/          # Reusable UI components
├── pages/              # Main application pages
├── hooks/              # Custom React hooks
├── utils/              # Utility functions
├── types/              # TypeScript type definitions
└── lib/                # Third-party integrations

supabase/
├── migrations/         # Database schema migrations
└── config/            # Supabase configuration
```

## 🚀 Deployment

### Vercel (Recommended)

1. **Connect Repository**
   - Import project to Vercel
   - Configure build settings (auto-detected)

2. **Environment Variables**
   ```
   VITE_SUPABASE_URL=your_production_supabase_url
   VITE_SUPABASE_ANON_KEY=your_production_supabase_anon_key
   ```

3. **Deploy**
   ```bash
   npm run build
   ```

### Manual Deployment

1. **Build for Production**
   ```bash
   npm run build
   ```

2. **Serve Static Files**
   - Deploy `dist/` folder to your hosting provider
   - Configure SPA routing (see `vercel.json` for reference)

## 🧪 Development

### Available Scripts

- `npm run dev` - Start development server
- `npm run build` - Build for production
- `npm run preview` - Preview production build
- `npm run lint` - Run ESLint
- `npm run check` - TypeScript type checking

### Code Quality

- **TypeScript**: Strict type checking enabled
- **ESLint**: Code linting with React-specific rules
- **Prettier**: Code formatting (recommended)
- **Husky**: Git hooks for quality assurance (optional)

## 🔒 Security

- **Authentication**: Secure user authentication via Supabase
- **Authorization**: Row Level Security (RLS) policies
- **Data Validation**: Input sanitization and validation
- **HTTPS**: SSL/TLS encryption in production
- **Security Headers**: Comprehensive security headers via Vercel

## 📊 Performance

- **Bundle Size**: Optimized with code splitting
- **Caching**: Efficient caching strategies
- **Images**: Optimized image loading
- **Database**: Efficient queries with proper indexing
- **Real-time**: Optimized Supabase subscriptions

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit changes (`git commit -m 'Add amazing feature'`)
4. Push to branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## 📝 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🆘 Support

For support, please open an issue in the GitHub repository or contact the development team.

## 🎯 Roadmap

- [ ] Mobile app (React Native)
- [ ] Advanced analytics
- [ ] Collaboration features
- [ ] AI-powered insights
- [ ] Integration with external services

---

**Built with ❤️ using React, TypeScript, and Supabase**
