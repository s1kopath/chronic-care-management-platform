# Chronic Care Management Platform

A comprehensive web platform for managing Chronic Care Management (CCM), Principal Care Management (PCM), Advanced Primary Care Management (APCM), and Annual Wellness Visits (AWV) programs.

## Features

### Core Modules

- **CCM (Chronic Care Management)**: ≥40 min/month tracking with CPT codes 99490/99439
- **PCM (Principal Care Management)**: ≥30 min/month tracking with CPT codes 99426/99427
- **APCM (Advanced Primary Care Management)**: QMB status tracking and Level 3 usage
- **AWV (Annual Wellness Visit)**: Age-appropriate questionnaires and preventive care planning

### Key Functionality

- **Patient Management**: CSV/Excel upload with eligibility engine
- **In-Browser Calling**: Twilio Voice SDK integration with recording and transcription
- **AI-Powered Documentation**: OpenAI integration for care plans and progress notes
- **Time Tracking**: Monthly minute accumulation with billing logic
- **Daily Reports**: Encrypted PDF reports for providers and billing exports
- **Role-Based Access Control**: Super Admin, Provider, Care Coordinator, Biller, etc.
- **Security**: HIPAA-compliant with MFA, encryption, and audit logging

## Tech Stack

### Backend

- **Node.js** with Express.js
- **PostgreSQL** database with Prisma ORM
- **Redis** for caching and job queues (BullMQ)
- **AWS Services**: S3, SES, KMS, RDS, ElastiCache
- **Twilio** for telephony and transcription
- **OpenAI API** for AI-generated content

### Frontend

- **React 18** with TypeScript
- **Vite** for build tooling
- **Tailwind CSS** for styling
- **React Router** for navigation
- **React Hook Form** with Zod validation
- **Axios** for API communication

## 🚀 Getting Started

### Prerequisites

Before running the project, ensure you have the following installed:

- **Node.js 18+** and npm
- **PostgreSQL 14+**
- **Redis 6+**
- **Git**

Optional (for full functionality):

- AWS Account (for S3, SES, etc.)
- Twilio Account
- OpenAI API Key

### 📋 Installation Methods

Choose one of the following methods to run the project:

## Method 1: Quick Setup (Recommended)

### Step 1: Install Dependencies

```bash
# Clone the repository (if not already done)
git clone <repository-url>
cd chronic-care-management-platform

# Install all dependencies (frontend + backend)
npm run setup
```

### Step 2: Database Setup

```bash
# Install and start PostgreSQL
# macOS with Homebrew:
brew install postgresql
brew services start postgresql

# Ubuntu/Debian:
sudo apt-get install postgresql postgresql-contrib
sudo systemctl start postgresql

# Create database
createdb ccm_platform
# Or using psql:
psql -U your_username -c "CREATE DATABASE ccm_platform;"
```

### Step 3: Redis Setup

```bash
# macOS with Homebrew:
brew install redis
brew services start redis

# Ubuntu/Debian:
sudo apt-get install redis-server
sudo systemctl start redis

# Verify Redis is running
redis-cli ping
# Should return "PONG"
```

### Step 4: Environment Configuration

```bash
# Navigate to server directory
cd server

# Copy environment template
cp env.example .env

# Edit the .env file with your settings
nano .env  # or use your preferred editor
```

### Step 5: Initialize Database

```bash
# Still in server directory
npm run db:push    # Create database schema
npm run db:seed    # Populate with demo data
```

### Step 6: Start the Application

```bash
# Go back to project root
cd ..

# Start both frontend and backend
npm run dev
```

**🎉 Success!** The application is now running:

- **Frontend**: http://localhost:5173
- **Backend API**: http://localhost:3001
- **Health Check**: http://localhost:3001/health

## Method 2: Docker Setup (Easiest)

### Prerequisites

- Docker and Docker Compose installed

### Step 1: Start All Services

```bash
# From project root
docker-compose up -d
```

### Step 2: Initialize Database

```bash
# Run database migrations
docker-compose exec server npm run db:push
docker-compose exec server npm run db:seed
```

**🎉 Success!** All services are running in Docker containers.

## Method 3: Manual Step-by-Step

### Step 1: Start Database Services

```bash
# Start PostgreSQL
brew services start postgresql  # macOS
# or
sudo systemctl start postgresql  # Linux

# Start Redis
brew services start redis  # macOS
# or
sudo systemctl start redis  # Linux
```

### Step 2: Backend Setup

```bash
cd server
npm install
cp env.example .env
# Edit .env file with your configuration
npm run db:push
npm run db:seed
npm run dev
```

### Step 3: Frontend Setup (New Terminal)

```bash
cd client
npm install
npm run dev
```

## 🔑 Demo Login Credentials

Once the application is running, you can log in with these demo accounts:

- **Super Admin**: `admin@demo.com` / `admin123`
- **Provider**: `provider@demo.com` / `provider123`
- **Care Coordinator**: `coordinator@demo.com` / `coordinator123`

## 🔧 Environment Configuration

Create a `.env` file in the `server` directory with the following variables:

```env
# Database Configuration
DATABASE_URL="postgresql://username:password@localhost:5432/ccm_platform"

# JWT Secret (Change in production!)
JWT_SECRET="your-super-secret-jwt-key-here"

# Server Configuration
PORT=3001
NODE_ENV=development
CLIENT_URL=http://localhost:5173
BASE_URL=http://localhost:3001

# Redis Configuration
REDIS_URL="redis://localhost:6379"

# Twilio Configuration (Optional for testing)
TWILIO_ACCOUNT_SID="your-twilio-account-sid"
TWILIO_AUTH_TOKEN="your-twilio-auth-token"
TWILIO_PHONE_NUMBER="+1234567890"
TWILIO_TWIML_APP_SID="your-twiml-app-sid"

# OpenAI Configuration (Optional for testing)
OPENAI_API_KEY="your-openai-api-key"

# AWS Configuration (Optional for testing)
AWS_ACCESS_KEY_ID="your-aws-access-key"
AWS_SECRET_ACCESS_KEY="your-aws-secret-key"
AWS_REGION="us-east-1"
AWS_S3_BUCKET="your-s3-bucket-name"
AWS_SES_FROM_EMAIL="noreply@yourdomain.com"
AWS_KMS_KEY_ID="your-kms-key-id"
```

## 🛠️ Troubleshooting

### Common Issues and Solutions

#### 1. Database Connection Error

```bash
# Check if PostgreSQL is running
brew services list | grep postgresql  # macOS
sudo systemctl status postgresql      # Linux

# Check if database exists
psql -l | grep ccm_platform

# Create database if it doesn't exist
createdb ccm_platform
```

#### 2. Port Already in Use

```bash
# Kill processes on ports 3001 and 5173
lsof -ti:3001 | xargs kill -9
lsof -ti:5173 | xargs kill -9

# Or use different ports in your .env file
PORT=3002  # Change backend port
```

#### 3. Redis Connection Error

```bash
# Check Redis status
redis-cli ping
# Should return "PONG"

# Start Redis if not running
brew services start redis  # macOS
sudo systemctl start redis  # Linux
```

#### 4. Node Modules Issues

```bash
# Clean install all dependencies
rm -rf node_modules package-lock.json
rm -rf server/node_modules server/package-lock.json
rm -rf client/node_modules client/package-lock.json
npm run setup
```

#### 5. Prisma Database Issues

```bash
cd server
npx prisma db push --force-reset  # Reset database schema
npm run db:seed                   # Re-seed with demo data
```

## 📊 Verification Steps

### 1. Check Backend Health

```bash
curl http://localhost:3001/health
# Should return: {"status":"OK","timestamp":"..."}
```

### 2. Check Database Connection

```bash
cd server
npx prisma db pull
# Should show database schema
```

### 3. Check Frontend Build

```bash
cd client
npm run build
# Should create dist/ folder
```

### 4. Check All Services

```bash
# Check if all services are running
ps aux | grep node
ps aux | grep postgres
ps aux | grep redis
```

## 🚀 Production Deployment

### Build for Production

```bash
# Build frontend
cd client
npm run build

# Start production server
cd ../server
npm start
```

### Environment Variables for Production

Make sure to update these in production:

- `JWT_SECRET` - Use a strong, random secret
- `NODE_ENV=production`
- `DATABASE_URL` - Use production database
- `REDIS_URL` - Use production Redis instance
- All API keys should be production keys

### Environment Configuration

Create a `.env` file in the `server` directory with:

```env
# Database
DATABASE_URL="postgresql://username:password@localhost:5432/ccm_platform"

# JWT
JWT_SECRET="your-super-secret-jwt-key-here"

# Server
PORT=3001
NODE_ENV=development
CLIENT_URL=http://localhost:5173
BASE_URL=http://localhost:3001

# Redis
REDIS_URL="redis://localhost:6379"

# Twilio
TWILIO_ACCOUNT_SID="your-twilio-account-sid"
TWILIO_AUTH_TOKEN="your-twilio-auth-token"
TWILIO_PHONE_NUMBER="+1234567890"
TWILIO_TWIML_APP_SID="your-twiml-app-sid"

# OpenAI
OPENAI_API_KEY="your-openai-api-key"

# AWS
AWS_ACCESS_KEY_ID="your-aws-access-key"
AWS_SECRET_ACCESS_KEY="your-aws-secret-key"
AWS_REGION="us-east-1"
AWS_S3_BUCKET="your-s3-bucket-name"

# AWS SES
AWS_SES_FROM_EMAIL="noreply@yourdomain.com"

# AWS KMS
AWS_KMS_KEY_ID="your-kms-key-id"
```

## Project Structure

```
chronic-care-management-platform/
├── client/                 # React frontend
│   ├── src/
│   │   ├── components/     # Reusable UI components
│   │   ├── contexts/       # React contexts (Auth, etc.)
│   │   ├── pages/          # Page components
│   │   ├── lib/            # Utilities and API client
│   │   └── main.tsx        # App entry point
│   ├── package.json
│   └── vite.config.ts
├── server/                 # Node.js backend
│   ├── routes/             # API route handlers
│   ├── middleware/         # Express middleware
│   ├── prisma/             # Database schema and migrations
│   ├── package.json
│   └── index.js            # Server entry point
├── package.json            # Root package.json
└── README.md
```

## API Endpoints

### Authentication

- `POST /api/auth/login` - User login
- `POST /api/auth/setup-mfa` - Setup MFA
- `POST /api/auth/enable-mfa` - Enable MFA
- `GET /api/auth/me` - Get current user

### Patients

- `GET /api/patients` - List patients with filtering
- `POST /api/patients/import` - Upload patient CSV/Excel
- `GET /api/patients/:id` - Get patient details
- `POST /api/patients/:id/eligibility/run` - Check eligibility

### Encounters & Calls

- `GET /api/encounters/queue` - Get call queue
- `POST /api/encounters` - Create encounter
- `POST /api/twilio/token` - Get Twilio capability token
- `POST /api/twilio/call/start` - Start call
- `POST /api/twilio/call/end` - End call

### AI Integration

- `POST /api/ai/care-plan/generate` - Generate care plan
- `POST /api/ai/progress-note/generate` - Generate progress note
- `POST /api/ai/awv-note/generate` - Generate AWV note

### Reports & Billing

- `POST /api/reports/daily/run` - Generate daily report
- `GET /api/billing/export` - Export billing data
- `GET /api/billing/summary` - Get billing summary

## User Roles & Permissions

### Super Admin

- Create and manage practices
- Assign care team members
- Configure AI templates
- Upload practice-specific PDFs
- Access all system features

### Provider (Billing/Supervising)

- View enrollments and care plans
- Access daily reports
- Export billing summaries
- Approve/reject AI-generated notes

### Care Coordinator

- Access call queue and dialer
- Complete questionnaires
- Capture consent
- Generate AI care plans/notes
- Log time and create requests

### Biller

- Access daily billing exports
- View encounter summaries
- Export CPT/ICD data

### Compliance Officer

- Access audit logs
- View call recordings and transcripts
- Run compliance audits

## Billing Logic

### CCM (Chronic Care Management)

- Monthly target: ≥40 minutes
- CPT codes: 99490 (first 20 min) + 99439 (each additional 20 min)
- Billing rules:
  - 0-39 min: Not billable
  - 40-59 min: 99490 + 99439 x1
  - 60-79 min: 99490 + 99439 x2
  - 80+ min: 99490 + 99439 x3+

### PCM (Principal Care Management)

- Monthly target: ≥30 minutes
- CPT codes: 99426 (first 30 min) + 99427 (each additional 30 min)
- Billing rules:
  - 0-29 min: Not billable
  - 30-59 min: 99426
  - 60-89 min: 99426 + 99427 x1
  - 90+ min: 99426 + 99427 x2+

## Security & Compliance

- **HIPAA Compliance**: PHI encryption at rest and in transit
- **Authentication**: JWT-based with optional MFA (TOTP)
- **Authorization**: Role-based access control (RBAC)
- **Audit Logging**: Comprehensive activity tracking
- **Data Encryption**: AWS KMS for key management
- **Secure Storage**: AWS S3 with server-side encryption
- **Network Security**: TLS 1.2+ for all communications

## 📚 Quick Reference

### Essential Commands

```bash
# Install dependencies
npm run setup

# Start development servers
npm run dev

# Database operations
cd server
npm run db:push      # Apply schema changes
npm run db:seed      # Populate demo data
npm run db:generate  # Generate Prisma client

# Build for production
cd client && npm run build
cd ../server && npm start

# Docker commands
docker-compose up -d                    # Start all services
docker-compose exec server npm run db:push  # Run migrations
docker-compose down                     # Stop all services
```

### Project URLs

- **Frontend**: http://localhost:5173
- **Backend API**: http://localhost:3001
- **Health Check**: http://localhost:3001/health
- **API Documentation**: http://localhost:3001/api-docs (if implemented)

## 🛠️ Development

### Database Migrations

```bash
cd server
npm run db:migrate    # Create new migration
npm run db:push       # Push schema changes
npm run db:generate   # Generate Prisma client
```

### Running Tests

```bash
npm test              # Run all tests
npm run test:client   # Run frontend tests
npm run test:server   # Run backend tests
```

### Building for Production

```bash
npm run build         # Build frontend
npm start            # Start production server
```

### Development Workflow

1. **Make changes** to the code
2. **Test locally** using `npm run dev`
3. **Run database migrations** if schema changed
4. **Test API endpoints** using the health check
5. **Build and test** production build

## Deployment

### Docker Deployment

```bash
docker-compose up -d
```

### AWS Deployment

1. Set up RDS PostgreSQL instance
2. Configure ElastiCache Redis cluster
3. Set up S3 bucket for file storage
4. Configure SES for email delivery
5. Deploy using AWS ECS or EC2

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests for new functionality
5. Submit a pull request

## License

This project is licensed under the MIT License - see the LICENSE file for details.

## 🎯 What to Expect

Once you have the application running, you'll have access to:

### **Dashboard**

- Overview of practice statistics
- Recent activity feed
- Quick action buttons

### **Patient Management**

- Upload patient CSV/Excel files
- View patient eligibility for CCM, PCM, APCM, AWV
- Search and filter patients
- Manage patient demographics and medical history

### **Call Queue**

- Prioritized list of patients to call
- In-browser dialer (with Twilio integration)
- Call recording and transcription
- Time tracking for billing

### **AI-Powered Features**

- Generate care plans automatically
- Create progress notes from call transcripts
- AWV questionnaire processing
- Customizable AI templates

### **Billing & Reports**

- Monthly minute tracking
- CPT code generation (99490/99439 for CCM, 99426/99427 for PCM)
- Daily encrypted reports
- Billing export functionality

### **User Management**

- Role-based access control
- Multi-factor authentication
- Audit logging
- Practice management

## 🆘 Support

For support and questions:

1. **Check the troubleshooting section** above for common issues
2. **Review the API documentation** in the codebase
3. **Create an issue** in the repository with:
   - Your operating system
   - Node.js version
   - Error messages
   - Steps to reproduce

## 📄 License

This project is licensed under the MIT License - see the LICENSE file for details.

---

**Happy coding! 🚀** The Chronic Care Management Platform is ready to help healthcare practices manage their CCM, PCM, APCM, and AWV programs efficiently.
