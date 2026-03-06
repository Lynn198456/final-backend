import { getCorsHeaders } from "@/lib/cors";
import { getBookCollectionName, getBorrowCollectionName, getDbName, getUserCollectionName } from "@/lib/dbConfig";
import { getClientPromise } from "@/lib/mongodb";
import jwt from "jsonwebtoken";
import { ObjectId } from "mongodb";
import { NextResponse } from "next/server";

const JWT_SECRET = process.env.JWT_SECRET || "mydefaulyjwtsecret";
const DB_NAME = getDbName();
const USER_COLLECTION = getUserCollectionName();
const BOOK_COLLECTION = getBookCollectionName();
const BORROW_COLLECTION = getBorrowCollectionName();

const FINAL_STATUSES = new Set([
  "CLOSE-NO-AVAILABLE-BOOK",
  "ACCEPTED",
  "CANCEL-ADMIN",
  "CANCEL-USER",
]);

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

export async function PATCH(req, context) {
  const corsHeaders = getCorsHeaders(req.headers.get("origin"));

  try {
    const params = await context.params;
    const requestId = params.id;
    if (!ObjectId.isValid(requestId)) {
      return NextResponse.json({ message: "Invalid borrow request id" }, { status: 400, headers: corsHeaders });
    }

    const user = await getRequestUser(req);
    if (!user) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 401, headers: corsHeaders });
    }

    const data = await req.json();
    const nextStatus = data.requestStatus;
    if (!nextStatus) {
      return NextResponse.json({ message: "requestStatus is required" }, { status: 400, headers: corsHeaders });
    }

    const normalized = nextStatus.toString().toUpperCase();
    if (!FINAL_STATUSES.has(normalized)) {
      return NextResponse.json({ message: "Invalid target requestStatus" }, { status: 400, headers: corsHeaders });
    }

    const client = await getClientPromise();
    const db = client.db(DB_NAME);
    const collection = db.collection(BORROW_COLLECTION);
    const borrowRequest = await collection.findOne({ _id: new ObjectId(requestId) });

    if (!borrowRequest) {
      return NextResponse.json({ message: "Borrow request not found" }, { status: 404, headers: corsHeaders });
    }

    if (borrowRequest.requestStatus !== "INIT") {
      return NextResponse.json({ message: "Request is already closed" }, { status: 409, headers: corsHeaders });
    }

    const role = (user.role || "USER").toUpperCase();
    const isAdmin = role === "ADMIN";

    if (!isAdmin && normalized !== "CANCEL-USER") {
      return NextResponse.json({ message: "USER can only set CANCEL-USER" }, { status: 403, headers: corsHeaders });
    }
    if (!isAdmin && borrowRequest.userId !== user._id.toString()) {
      return NextResponse.json({ message: "Cannot modify other user's request" }, { status: 403, headers: corsHeaders });
    }
    if (isAdmin && normalized === "CANCEL-USER") {
      return NextResponse.json({ message: "ADMIN cannot set CANCEL-USER" }, { status: 403, headers: corsHeaders });
    }

    if (isAdmin && normalized === "ACCEPTED") {
      const bookId = borrowRequest.bookId;
      if (!ObjectId.isValid(bookId)) {
        return NextResponse.json({ message: "Borrow request has invalid book id" }, { status: 400, headers: corsHeaders });
      }

      const bookUpdate = await db.collection(BOOK_COLLECTION).findOneAndUpdate(
        { _id: new ObjectId(bookId), status: { $ne: "DELETED" }, quantity: { $gt: 0 } },
        { $inc: { quantity: -1 }, $set: { updatedAt: new Date() } },
        { returnDocument: "after" }
      );

      if (!bookUpdate) {
        await collection.updateOne(
          { _id: new ObjectId(requestId), requestStatus: "INIT" },
          { $set: { requestStatus: "CLOSE-NO-AVAILABLE-BOOK", updatedAt: new Date(), handledBy: user.email } }
        );
        const closed = await collection.findOne({ _id: new ObjectId(requestId) });
        return NextResponse.json(closed, { status: 200, headers: corsHeaders });
      }
    }

    await collection.updateOne(
      { _id: new ObjectId(requestId), requestStatus: "INIT" },
      {
        $set: {
          requestStatus: normalized,
          updatedAt: new Date(),
          handledBy: user.email,
        },
      }
    );
    const updated = await collection.findOne({ _id: new ObjectId(requestId) });

    return NextResponse.json(updated, { status: 200, headers: corsHeaders });
  } catch (error) {
    return NextResponse.json({
      message: process.env.NODE_ENV === "production" ? "Internal server error" : error.toString(),
    }, {
      status: 500,
      headers: corsHeaders,
    });
  }
}

