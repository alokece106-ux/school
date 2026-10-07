# JPID Public School Website & Management System

> **"Learning today, making a better tomorrow."**  
> Established 2000 • Bahraich, Uttar Pradesh, India

A modern, full-stack school portal and management system built with React, TypeScript, Vite, Express, and Supabase.

---

## 🌟 Key Features

- **Public Website:**
  - Modern, responsive landing page with school values, facilities, and notices.
  - Academics, Admission, Teachers showcase, Gallery, Educational Games, and Contact information.
  - Bilingual support (English & Hindi) powered by `react-i18next`.
  - Light & Dark mode support.

- **Student Portal:**
  - Secure login with roll number and password.
  - Personal student dashboard, profile viewer, and credential management.
  - Online fee payment portal and payment history.
  - Grievance & complaint registration system.

- **Administration Portal:**
  - Comprehensive admin dashboard.
  - Student admission application management.
  - Teacher management and directory controls.
  - Fee management: collect fees, view metrics, track pending balances, class-wise reports.
  - Complaint tracking and resolution workflows.

---

## 🏗️ Architecture & Tech Stack

```
school-website/
├── frontend/          # React 19 + TypeScript + Vite + Vanilla CSS
├── backend/           # Node.js + Express + TypeScript + tsx
└── supabase/          # Database migrations & schemas
```

- **Frontend:**
  - React 19, TypeScript, Vite
  - React Router DOM v7
  - Lucide React Icons
  - i18next & react-i18next
  - Vanilla CSS design system

- **Backend:**
  - Express.js, TypeScript, tsx
  - Supabase client (`@supabase/supabase-js`)
  - Aadhaar cryptographic hashing / masked data storage
  - CORS, dotenv

- **Database:**
  - PostgreSQL hosted on Supabase
  - Normalized schemas for students, fees, complaints, teachers, and admissions.

---

## 🚀 Getting Started

### Prerequisites

- Node.js (v18+ recommended)
- npm or pnpm
- Git

### 1. Clone the repository

```bash
git clone <repository-url>
cd "school website"
```

### 2. Frontend Setup

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```
The frontend will start at `http://localhost:5173/`.

### 3. Backend Setup

```bash
cd ../backend
cp .env.example .env
npm install
npm run dev
```
The backend API server will start at `http://localhost:5000/`.

---

## 📜 License

Private & Proprietary — JPID Public School. All rights reserved.

