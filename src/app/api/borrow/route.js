import { getCorsHeaders } from "@/lib/cors";
import { getBookCollectionName, getBorrowCollectionName, getDbName, getUserCollectionName } from "@/lib/dbConfig";
import { getClientPromise } from "@/lib/mongodb";
import jwt from "jsonwebtoken";
import { NextResponse } from "next/server";

const JWT_SECRET = process.env.JWT_SECRET || "mydefaulyjwtsecret";
const DB_NAME = getDbName();
const USER_COLLECTION = getUserCollectionName();
const BOOK_COLLECTION = getBookCollectionName();
const BORROW_COLLECTION = getBorrowCollectionName();

async function getRequestUser(req) {
  const token = req.cookies.get("token")?.value;
  if (!token) {
    return null;
  }

  const payload = jwt.verify(token, JWT_SECRET);
  const client = await getClientPromise();
  const db = client.db(DB_NAME);
  return db.collection(USER_COLLECTION).findOne({ email: payload.email });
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
      return NextResponse.json({ message: "Unauthorized" }, { status: 401, headers: corsHeaders });
    }

    const client = await getClientPromise();
    const db = client.db(DB_NAME);
    const isAdmin = (user.role || "USER").toUpperCase() === "ADMIN";
    const query = isAdmin ? {} : { userId: user._id.toString() };
    const rows = await db.collection(BORROW_COLLECTION).find(query).sort({ createdAt: -1 }).toArray();

    return NextResponse.json(rows, { status: 200, headers: corsHeaders });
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
      return NextResponse.json({ message: "Unauthorized" }, { status: 401, headers: corsHeaders });
    }

    if ((user.role || "USER").toUpperCase() !== "USER") {
      return NextResponse.json({ message: "Only USER can submit borrow requests" }, { status: 403, headers: corsHeaders });
    }

    const data = await req.json();
    const { bookName, note, targetDate } = data;
    if (!bookName || !targetDate) {
      return NextResponse.json({ message: "bookName and targetDate are required" }, { status: 400, headers: corsHeaders });
    }

    const parsedTargetDate = new Date(targetDate);
    if (Number.isNaN(parsedTargetDate.getTime())) {
      return NextResponse.json({ message: "Invalid targetDate" }, { status: 400, headers: corsHeaders });
    }

    const client = await getClientPromise();
    const db = client.db(DB_NAME);
    const book = await db.collection(BOOK_COLLECTION).findOne(
      {
        title: { $regex: `^${bookName.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, $options: "i" },
        status: { $ne: "DELETED" },
      },
      { sort: { createdAt: -1 } }
    );

    if (!book) {
      return NextResponse.json({ message: "Target book not found by bookName" }, { status: 404, headers: corsHeaders });
    }

    const now = new Date();
    const result = await db.collection(BORROW_COLLECTION).insertOne({
      userId: user._id.toString(),
      username: user.username || user.email?.split("@")[0] || "user",
      userEmail: user.email,
      bookId: book._id.toString(),
      bookName: book.title,
      createdAt: now,
      targetDate: parsedTargetDate,
      requestStatus: "INIT",
      note: note || "",
      updatedAt: now,
    });

    return NextResponse.json({ id: result.insertedId }, { status: 201, headers: corsHeaders });
  } catch (error) {
    return NextResponse.json({
      message: process.env.NODE_ENV === "production" ? "Internal server error" : error.toString(),
    }, {
      status: 500,
      headers: corsHeaders,
    });
  }
}
