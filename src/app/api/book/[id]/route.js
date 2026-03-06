import { getCorsHeaders } from "@/lib/cors";
import { getBookCollectionName, getDbName, getUserCollectionName } from "@/lib/dbConfig";
import { getClientPromise } from "@/lib/mongodb";
import jwt from "jsonwebtoken";
import { ObjectId } from "mongodb";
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

function normalizeId(id) {
  if (!ObjectId.isValid(id)) {
    return null;
  }
  return new ObjectId(id);
}

export async function OPTIONS(req) {
  const corsHeaders = getCorsHeaders(req.headers.get("origin"));
  return new Response(null, {
    status: 200,
    headers: corsHeaders,
  });
}

export async function GET(req, context) {
  const corsHeaders = getCorsHeaders(req.headers.get("origin"));

  try {
    const params = await context.params;
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401, headers: corsHeaders });
    }

    const oid = normalizeId(params.id);
    if (!oid) {
      return NextResponse.json({ message: "Invalid book id" }, { status: 400, headers: corsHeaders });
    }

    const client = await getClientPromise();
    const db = client.db(DB_NAME);
    const isAdmin = (user.role || "USER").toUpperCase() === "ADMIN";
    const query = isAdmin ? { _id: oid } : { _id: oid, status: { $ne: "DELETED" } };
    const book = await db.collection(BOOK_COLLECTION).findOne(query);

    if (!book) {
      return NextResponse.json({ message: "Book not found" }, { status: 404, headers: corsHeaders });
    }

    return NextResponse.json(book, { status: 200, headers: corsHeaders });
  } catch (error) {
    return NextResponse.json({
      message: process.env.NODE_ENV === "production" ? "Internal server error" : error.toString(),
    }, {
      status: 500,
      headers: corsHeaders,
    });
  }
}

export async function PATCH(req, context) {
  const corsHeaders = getCorsHeaders(req.headers.get("origin"));

  try {
    const params = await context.params;
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401, headers: corsHeaders });
    }
    if ((user.role || "USER").toUpperCase() !== "ADMIN") {
      return NextResponse.json({ message: "Forbidden: ADMIN only" }, { status: 403, headers: corsHeaders });
    }

    const oid = normalizeId(params.id);
    if (!oid) {
      return NextResponse.json({ message: "Invalid book id" }, { status: 400, headers: corsHeaders });
    }

    const data = await req.json();
    const updateFields = {};
    for (const key of ["title", "author", "quantity", "location", "status"]) {
      if (data[key] !== undefined) {
        updateFields[key] = key === "quantity" ? Number(data[key]) : data[key];
      }
    }
    updateFields.updatedAt = new Date();

    const client = await getClientPromise();
    const db = client.db(DB_NAME);
    const updateResult = await db.collection(BOOK_COLLECTION).updateOne(
      { _id: oid },
      { $set: updateFields }
    );

    if (!updateResult.matchedCount) {
      return NextResponse.json({ message: "Book not found" }, { status: 404, headers: corsHeaders });
    }

    const updatedBook = await db.collection(BOOK_COLLECTION).findOne({ _id: oid });
    return NextResponse.json(updatedBook, { status: 200, headers: corsHeaders });
  } catch (error) {
    return NextResponse.json({
      message: process.env.NODE_ENV === "production" ? "Internal server error" : error.toString(),
    }, {
      status: 500,
      headers: corsHeaders,
    });
  }
}

export async function DELETE(req, context) {
  const corsHeaders = getCorsHeaders(req.headers.get("origin"));

  try {
    const params = await context.params;
    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401, headers: corsHeaders });
    }
    if ((user.role || "USER").toUpperCase() !== "ADMIN") {
      return NextResponse.json({ message: "Forbidden: ADMIN only" }, { status: 403, headers: corsHeaders });
    }

    const oid = normalizeId(params.id);
    if (!oid) {
      return NextResponse.json({ message: "Invalid book id" }, { status: 400, headers: corsHeaders });
    }

    const client = await getClientPromise();
    const db = client.db(DB_NAME);
    const deleteResult = await db.collection(BOOK_COLLECTION).updateOne(
      { _id: oid, status: { $ne: "DELETED" } },
      {
        $set: {
          status: "DELETED",
          deletedAt: new Date(),
          deletedBy: user.email,
          updatedAt: new Date(),
        },
      }
    );

    if (!deleteResult.matchedCount) {
      return NextResponse.json({ message: "Book not found" }, { status: 404, headers: corsHeaders });
    }

    return NextResponse.json({ message: "Book soft deleted" }, { status: 200, headers: corsHeaders });
  } catch (error) {
    return NextResponse.json({
      message: process.env.NODE_ENV === "production" ? "Internal server error" : error.toString(),
    }, {
      status: 500,
      headers: corsHeaders,
    });
  }
}
