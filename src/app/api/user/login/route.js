
// REFERENCE: This file is provided as a user login example.
// Students must implement authentication and role-based logic as required in the exam.
import { getCorsHeaders } from "@/lib/cors";
import { getDbName, getUserCollectionName } from "@/lib/dbConfig";
import { getClientPromise } from "@/lib/mongodb";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { NextResponse } from "next/server";

const JWT_SECRET = process.env.JWT_SECRET || "mydefaulyjwtsecret"; // Use a strong secret in production
const DB_NAME = getDbName();
const USER_COLLECTION = getUserCollectionName();

export async function OPTIONS(req) {
  const corsHeaders = getCorsHeaders(req.headers.get("origin"));
  return new Response(null, {
    status: 200,
    headers: corsHeaders,
  });
}

export async function POST(req) {
  const corsHeaders = getCorsHeaders(req.headers.get("origin"));
  const data = await req.json();
  const { email, password } = data;

  if (!email || !password) {
    return NextResponse.json({
      message: "Missing email or password"
    }, {
      status: 400,
      headers: corsHeaders
    });
  }

  try {
    const client = await getClientPromise();
    const db = client.db(DB_NAME);
    const user = await db.collection(USER_COLLECTION).findOne({ email });
    if (!user) {
      return NextResponse.json({
        message: "Invalid email or password"
      }, {
        status: 401,
        headers: corsHeaders
      });
    }
    const passwordMatch = await bcrypt.compare(password, user.password);
    if (!passwordMatch) {
      return NextResponse.json({
        message: "Invalid email or password"
      }, {
        status: 401,
        headers: corsHeaders
      });
    }
    // Generate JWT
    const token = jwt.sign({
      id: user._id,
      email: user.email,
      username: user.username
    }, JWT_SECRET, { expiresIn: "7d" });

    // Set JWT as HTTP-only cookie
    const response = NextResponse.json({
      message: "Login successful"
    }, {
      status: 200,
      headers: corsHeaders
    });
    response.cookies.set("token", token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7, // 7 days
      secure: process.env.NODE_ENV === "production"
    });
    return response;
  } catch (exception) {
    return NextResponse.json({
      message: process.env.NODE_ENV === "production" ? "Internal server error" : exception.toString()
    }, {
      status: 500,
      headers: corsHeaders
    });
  }
}
