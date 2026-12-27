import { withUser } from "@/lib/api";
import { listLinks, listWords } from "@/lib/db/words";
import { toCsv } from "@/lib/export";

export const GET = (request: Request) =>
  withUser(async (db, userId) => {
    const [words, links] = await Promise.all([listWords(db, userId), listLinks(db, userId)]);
    const json = new URL(request.url).searchParams.get("format") === "json";
    const termOf = new Map(words.map((word) => [word.id, word.term]));
    const withLinks = words.map((word) => ({
      ...word,
      related: links.flatMap(({ a, b, kind }) =>
        a === word.id ? [{ term: termOf.get(b), kind }] : b === word.id ? [{ term: termOf.get(a), kind }] : [],
      ),
    }));
    const name = `commonplace-${new Date().toISOString().slice(0, 10)}.${json ? "json" : "csv"}`;
    // The byte order mark makes Excel read the CSV as UTF-8.
    return new Response(json ? JSON.stringify(withLinks, null, 2) : `﻿${toCsv(words)}`, {
      headers: {
        "content-type": json ? "application/json; charset=utf-8" : "text/csv; charset=utf-8",
        "content-disposition": `attachment; filename="${name}"`,
        "cache-control": "no-store",
      },
    });
  });
