# Loan Management System (Starter MVP)

## Stack
- Frontend: React + Vite
- Backend: Node.js + Express
- Database: MongoDB + Mongoose
- Authentication: JWT
- Local document uploads: Multer

## Requirements
- Node.js 20+ and MongoDB running locally.
- This is a development starter. Do not deploy with real Aadhaar/PAN/bank documents until access controls, private storage, backups, and security review are completed.

## 1. Backend setup
```bash
cd backend
cp .env.example .env
npm install
npm run dev
```
Edit `.env` and set `JWT_SECRET` to a long random value. The default MongoDB URI is `mongodb://127.0.0.1:27017/loan_management_system`.

Create the first Owner account:
```bash
npm run seed:owner
```
The seed script uses `OWNER_NAME`, `OWNER_EMAIL`, `OWNER_PHONE`, and `OWNER_PASSWORD` from `.env`.

Backend runs at `http://localhost:5000`.

## 2. Frontend setup
Open another terminal:
```bash
cd frontend
npm install
npm run dev
```
Open the Vite URL printed in the terminal (normally `http://localhost:5173`).

## Current MVP features
- Owner login by email or phone.
- Owner dashboard summary and recent payments.
- Create/list/search employees.
- Employee login by email or phone.
- Employee dashboard and customer creation.
- Customer and guarantor details with image uploads.
- Loan amount, interest amount, duration and installment frequency.
- Automatic total payable and generated installment dates.
- Customer detail page with installment list.
- Cash payment recording including partial payments.
- Owner can view all customers and payment history.
- Employees can access only their own customers and loans.

## Notes / limitations
- Interest is entered as a fixed amount, per your requirements.
- Custom installment frequency is configured as a number of days.
- For the starter, installment amount is total payable divided by installment count. Duration/frequency determines the count.
- Partial payments are recorded against the selected installment; installment becomes Paid only when fully covered.
- File uploads are stored locally in `backend/uploads`. Files are served through an authenticated API route.
- This is a starter, not a production-ready financial system. Validate calculations and legal requirements before real use.
