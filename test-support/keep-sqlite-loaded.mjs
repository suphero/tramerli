// better-sqlite3'ü ana thread'de de yükler. Yoksa onu kullanan son test thread'i kapanırken kütüphane
// bellekten atılır, ardından Node o thread'in kalan sqlite nesnelerini temizlerken çöker (SIGSEGV).
import Database from "better-sqlite3";

export default function setup() {
  new Database(":memory:").close();
}
