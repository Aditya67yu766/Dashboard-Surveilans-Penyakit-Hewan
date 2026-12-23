const regionLevels = ["provinces", "regencies", "districts", "villages"] as const;
type RegionLevel = (typeof regionLevels)[number];

const parentCodePatterns: Partial<Record<RegionLevel, RegExp>> = {
  regencies: /^\d{2}$/,
  districts: /^\d{2}\.\d{2}$/,
  villages: /^\d{2}\.\d{2}\.\d{2}$/,
};

function isRegionLevel(level: string | null): level is RegionLevel {
  return regionLevels.some((validLevel) => validLevel === level);
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const level = searchParams.get("level");
  if (!isRegionLevel(level)) {
    return Response.json({ error: "Tingkat wilayah tidak valid." }, { status: 400 });
  }

  const regionLevel = level;
  const parentCode = searchParams.get("parentCode");
  const codePattern = parentCodePatterns[regionLevel];
  if ((codePattern && (!parentCode || !codePattern.test(parentCode))) || (!codePattern && parentCode)) {
    return Response.json({ error: "Kode wilayah induk tidak valid." }, { status: 400 });
  }

  const url = regionLevel === "provinces"
    ? "https://wilayah.id/api/provinces.json"
    : `https://wilayah.id/api/${regionLevel}/${parentCode}.json`;
  try {
    const upstream = await fetch(url, { next: { revalidate: 86400 }, signal: AbortSignal.timeout(10000) });
    if (!upstream.ok) {
      console.error(`Wilayah API returned ${upstream.status} for ${regionLevel}.`);
      return Response.json({ error: "Data wilayah sedang tidak dapat dimuat." }, { status: 502 });
    }

    const payload: unknown = await upstream.json();
    if (!payload || typeof payload !== "object" || !("data" in payload) || !Array.isArray(payload.data)) {
      console.error(`Wilayah API returned an invalid response for ${regionLevel}.`);
      return Response.json({ error: "Data wilayah tidak valid." }, { status: 502 });
    }
    const data = payload.data.filter((option): option is { code: string; name: string } =>
      Boolean(option)
      && typeof option === "object"
      && "code" in option
      && typeof option.code === "string"
      && "name" in option
      && typeof option.name === "string",
    );
    if (data.length !== payload.data.length) {
      console.error(`Wilayah API returned malformed entries for ${regionLevel}.`);
      return Response.json({ error: "Data wilayah tidak valid." }, { status: 502 });
    }
    return Response.json({ data });
  } catch (error) {
    console.error(`Wilayah API request failed for ${regionLevel}:`, error);
    return Response.json({ error: "Gagal terhubung ke layanan data wilayah." }, { status: 502 });
  }
}
