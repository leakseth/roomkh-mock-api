# RoomKH Mock API (JSON Server)

This is a temporary hosted mock API for the RoomKH React frontend. It uses `json-server` and returns response wrappers that match the Spring Boot API design:

{
  "success": true,
  "message": "...",
  "data": {}
}

> This is not the final Spring Boot backend. It lets the frontend team develop and test before the real backend is ready.

## 1. Project files

roomkh-mock-api/
├── db.json         # Mock data: properties, users, locations, FAQ
├── server.js       # Custom API routes and response wrapper
├── package.json
└── README.md

Put the downloaded files into the same folder, named exactly as shown above.

## 2. Run locally

Requirements: Node.js LTS installed.

npm install
npm start

The server starts at:

http://localhost:3000/api/v1

## 3. Test endpoints

Open these links in a browser or test them using Postman.

**Public & User Endpoints:**
GET http://localhost:3000/api/v1/home
GET http://localhost:3000/api/v1/properties
GET http://localhost:3000/api/v1/properties?page=1&size=2
GET http://localhost:3000/api/v1/properties?property_type=ROOM&purpose=RENT
GET http://localhost:3000/api/v1/properties/101
GET http://localhost:3000/api/v1/properties/101/similar
GET http://localhost:3000/api/v1/locations
GET http://localhost:3000/api/v1/help/topics
GET http://localhost:3000/api/v1/faqs
GET http://localhost:3000/api/v1/seller/dashboard
GET http://localhost:3000/api/v1/auth/me

**Admin Dashboard Endpoints (New):**
// Main Dashboard
GET http://localhost:3000/api/v1/admin/dashboard/stats

// Users Management
GET http://localhost:3000/api/v1/admin/users/stats
GET http://localhost:3000/api/v1/admin/users?page=1&size=10

// Owners Management
GET http://localhost:3000/api/v1/admin/owners/stats
GET http://localhost:3000/api/v1/admin/owners?page=1&size=10

// Listings Management
GET http://localhost:3000/api/v1/admin/properties/stats
GET http://localhost:3000/api/v1/admin/properties?page=1&size=10&status=Active
GET http://localhost:3000/api/v1/admin/properties/101
GET http://localhost:3000/api/v1/admin/properties/export

## 4. Mock login accounts

For mock login, the server only checks whether the email exists in `db.json`; any non-empty password works (e.g., `Password@123`).

| Email | Role |
|---|---|
| `admin@roomkh.com` | `ADMIN` |
| `contact@sokunprop.com` | `SELLER` |
| `dara@example.com` | `AGENT` |
| `sreypov@example.com` | `USER` |

Request:

POST http://localhost:3000/api/v1/auth/login
Content-Type: application/json

{
  "email": "admin@roomkh.com",
  "password": "Password@123",
  "remember_me": true
}

The mock API returns a fake JWT token. It is only for frontend development; it does not provide real authentication.

## 5. Frontend Axios setup

Create `src/api/axiosClient.js` in the React project:

import axios from "axios";

const axiosClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || "http://localhost:3000/api/v1",
  headers: {
    "Content-Type": "application/json"
  }
});

axiosClient.interceptors.request.use((config) => {
  const token = localStorage.getItem("access_token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export default axiosClient;

Example admin request:

import axiosClient from "./axiosClient";

const response = await axiosClient.get("/admin/properties", {
  params: {
    status: "Active",
    page: 1,
    size: 10
  }
});

const properties = response.data.data;

## 6. Deploy to Render

1. Create a GitHub repository named `roomkh-mock-api`.
2. Upload `db.json`, `server.js`, `package.json`, and this `README.md`.
3. On Render, select **New +** → **Web Service**.
4. Connect the GitHub repository.
5. Configure:

Runtime: Node
Build Command: npm install
Start Command: npm start

6. Click Deploy.
7. Copy the deployed URL, for example:

https://roomkh-mock-api.onrender.com

8. Send this base URL to the frontend team:

https://roomkh-mock-api.onrender.com/api/v1

Frontend production/development config example:

VITE_API_BASE_URL=https://roomkh-mock-api.onrender.com/api/v1

## 7. Important limitations

- Image URLs in `db.json` are public Unsplash URLs so the frontend can display them immediately.
- Register/Add/Edit operations write data into JSON Server memory/file while the server runs. It is not a real production database.
- Login, forgot password, reset password, and `/auth/me` are mock responses.
- Google OAuth cannot work in a JSON Server-only application.
- When the Spring Boot backend is ready, keep JSON field names and endpoints identical, then the frontend only changes `VITE_API_BASE_URL`.