// REFERENCE: This file is provided as a user registration example.
// Students must implement authentication and role-based logic as required in the exam.
import { getCorsHeaders } from "@/lib/cors";
import { getDbName, getUserCollectionName } from "@/lib/dbConfig";
import { getClientPromise } from "@/lib/mongodb";
import { NextResponse } from "next/server";
import jwt from "jsonwebtoken";

const JWT_SECRET = process.env.JWT_SECRET || "mydefaulyjwtsecret";
const DB_NAME = getDbName();
const USER_COLLECTION = getUserCollectionName();

export async function OPTIONS(req) {
  const corsHeaders = getCorsHeaders(req.headers.get("origin"));
  return new Response(null, {
    status: 200,
    headers: corsHeaders,
  });
}

export async function GET (req) {
  const corsHeaders = getCorsHeaders(req.headers.get("origin"));

  try {
    const token = req.cookies.get("token")?.value;
    if (!token) {
      return NextResponse.json({
        message: "Unauthorized"
      }, {
        status: 401,
        headers: corsHeaders
      });
    }

    const payload = jwt.verify(token, JWT_SECRET);
    const client = await getClientPromise();
    const db = client.db(DB_NAME);
    const profile = await db.collection(USER_COLLECTION).findOne(
      { email: payload.email },
      { projection: { password: 0 } }
    );

    if (!profile) {
      return NextResponse.json({
        message: "Profile not found"
      }, {
        status: 404,
        headers: corsHeaders
      });
    }

    return NextResponse.json(profile, {
      headers: corsHeaders
    })
  }
  catch(error) {
    return NextResponse.json({
      message: error.toString()
    }, {
      status: 500,
      headers: corsHeaders
    })
  }
}
