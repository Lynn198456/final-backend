import { getCorsHeaders } from "@/lib/cors";
import { getBookCollectionName, getDbName, getUserCollectionName } from "@/lib/dbConfig";
import { getClientPromise } from "@/lib/mongodb";
import jwt from "jsonwebtoken";
import { NextResponse } from "next/server";

const JWT_SECRET = process.env.JWT_SECRET || "mydefaulyjwtsecret";
const DB_NAME = getDbName();
const USER_COLLECTION = getUserCollectionName();
const BOOK_COLLECTION = getBookCollectionName();

async function getRequestUser(req) {
  const token = req.cookies.get("token")?.value;
  if (!token) {
    return null;
  }

  const payload = jwt.verify(token, JWT_SECRET);
  const client = await getClientPromise();
  const db = client.db(DB_NAME);
  const user = await db.collection(USER_COLLECTION).findOne({ email: payload.email });
  return user;
}

export async function OPTIONS(req) {
  const corsHeaders = getCorsHeaders(req.headers.get("origin"));
  return new Response(null, {
    status: 200,
    headers: corsHeaders,
  });
}

export async function GET(req) {
  const corsHeaders = getCorsHeaders(req.headers.get("origin"));

  try {
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({
        message: "Unauthorized",
      }, {
        status: 401,
        headers: corsHeaders,
      });
    }

    const client = await getClientPromise();
    const db = client.db(DB_NAME);
    const isAdmin = (user.role || "USER").toUpperCase() === "ADMIN";
    const { searchParams } = new URL(req.url);
    const title = searchParams.get("title")?.trim();
    const author = searchParams.get("author")?.trim();

    const query = isAdmin ? {} : { status: { $ne: "DELETED" } };
    if (title) {
      query.title = { $regex: title, $options: "i" };
    }
    if (author) {
      query.author = { $regex: author, $options: "i" };
    }

    const books = await db.collection(BOOK_COLLECTION).find(query).sort({ createdAt: -1 }).toArray();

    return NextResponse.json(books, {
      status: 200,
      headers: corsHeaders,
    });
  } catch (error) {
    return NextResponse.json({
      message: process.env.NODE_ENV === "production" ? "Internal server error" : error.toString(),
    }, {
      status: 500,
      headers: corsHeaders,
    });
  }
}

export async function POST(req) {
  const corsHeaders = getCorsHeaders(req.headers.get("origin"));

  try {
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({
        message: "Unauthorized",
      }, {
        status: 401,
        headers: corsHeaders,
      });
    }

    if ((user.role || "USER").toUpperCase() !== "ADMIN") {
      return NextResponse.json({
        message: "Forbidden: ADMIN only",
      }, {
        status: 403,
        headers: corsHeaders,
      });
    }

    const data = await req.json();
    const { title, author, quantity, location } = data;

    if (!title || !author || quantity === undefined || !location) {
      return NextResponse.json({
        message: "Missing mandatory fields",
      }, {
        status: 400,
        headers: corsHeaders,
      });
    }

    const client = await getClientPromise();
    const db = client.db(DB_NAME);
    const result = await db.collection(BOOK_COLLECTION).insertOne({
      title,
      author,
      quantity: Number(quantity),
      location,
      status: "ACTIVE",
      createdAt: new Date(),
      createdBy: user.email,
    });

    return NextResponse.json({
      id: result.insertedId,
    }, {
      status: 201,
      headers: corsHeaders,
    });
  } catch (error) {
    return NextResponse.json({
      message: process.env.NODE_ENV === "production" ? "Internal server error" : error.toString(),
    }, {
      status: 500,
      headers: corsHeaders,
    });
  }
}
