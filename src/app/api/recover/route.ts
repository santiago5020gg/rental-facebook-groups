import { NextResponse } from "next/server";
import { writeFile } from "fs/promises";
import path from "path";

const APIFY_API_BASE = "https://api.apify.com/v2";

function getColombiaTimestamp(): string {
  const now = new Date();
  const co = new Date(now.toLocaleString("en-US", { timeZone: "America/Bogota" }));
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${co.getFullYear()}-${pad(co.getMonth() + 1)}-${pad(co.getDate())}-${pad(co.getHours())}-${pad(co.getMinutes())}-${pad(co.getSeconds())}`;
}

export async function POST() {
  const token = process.env.APIFY_API_KEY;
  if (!token) {
    return NextResponse.json({ error: "APIFY_API_KEY no configurada en .env" }, { status: 500 });
  }

  try {
    const runsRes = await fetch(
      `${APIFY_API_BASE}/acts/apify~facebook-groups-scraper/runs?token=${token}&limit=5&desc=true`
    );
    if (!runsRes.ok) {
      return NextResponse.json({ error: `Error al consultar runs de Apify (${runsRes.status})` }, { status: 502 });
    }

    const runsData = await runsRes.json();
    const runs = runsData.data?.items || [];

    const succeeded = runs.find((r: { status: string }) => r.status === "SUCCEEDED");
    if (!succeeded) {
      return NextResponse.json({ error: "No se encontró ningún run exitoso reciente." }, { status: 404 });
    }

    const datasetId = succeeded.defaultDatasetId;
    const itemsRes = await fetch(`${APIFY_API_BASE}/datasets/${datasetId}/items?token=${token}`);
    if (!itemsRes.ok) {
      return NextResponse.json({ error: `Error al descargar dataset (${itemsRes.status})` }, { status: 502 });
    }

    const posts = await itemsRes.json();

    const timestamp = getColombiaTimestamp();
    const filename = `${timestamp}-raw.json`;
    const resultsDir = path.join(process.cwd(), "results");
    const filePath = path.join(resultsDir, filename);

    await writeFile(filePath, JSON.stringify(posts, null, 2), "utf-8");

    return NextResponse.json({
      success: true,
      filename,
      totalPosts: posts.length,
      runId: succeeded.id,
      startedAt: succeeded.startedAt,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Error desconocido" },
      { status: 500 }
    );
  }
}
