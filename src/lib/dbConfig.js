const DB_NAME = process.env.MONGODB_DB_NAME || "wad_final_db";
const USER_COLLECTION = process.env.MONGODB_USER_COLLECTION || "users";
const BOOK_COLLECTION = process.env.MONGODB_BOOK_COLLECTION || "book";
const BORROW_COLLECTION = process.env.MONGODB_BORROW_COLLECTION || "borrow";

export function getDbName() {
  return DB_NAME;
}

export function getUserCollectionName() {
  return USER_COLLECTION;
}

export function getBookCollectionName() {
  return BOOK_COLLECTION;
}

export function getBorrowCollectionName() {
  return BORROW_COLLECTION;
}
