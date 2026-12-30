export async function readSyllabus(file: File): Promise<string> {
  const ext = file.name.toLowerCase().split(".").pop();
  if (ext === "txt" || ext === "csv") return file.text();
  if (ext === "docx") {
    const { unzipSync, strFromU8 } = await import("fflate");
    const doc = unzipSync(new Uint8Array(await file.arrayBuffer()), {
      filter: (x) => x.name === "word/document.xml" && x.originalSize < 12000000,
    })["word/document.xml"];
    if (!doc) return "";
    const xml = new DOMParser().parseFromString(strFromU8(doc), "application/xml");
    const body = xml.getElementsByTagName("w:body")[0];
    if (!body) return "";
    return Array.from(body.children)
      .map((el) =>
        el.localName === "tbl"
          ? Array.from(el.getElementsByTagName("w:tr"))
              .map((r) =>
                Array.from(r.getElementsByTagName("w:tc"))
                  .map((c) => c.textContent)
                  .join(" ")
              )
              .join("\n")
          : el.textContent
      )
      .join("\n");
  }
  if (ext !== "pdf") return "";
  const { loadPdfjs } = await import("../planner-library");
  const pdfjs = await loadPdfjs();
  const loading = pdfjs.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    isEvalSupported: false,
    useSystemFonts: true,
  }) as { promise: Promise<any>; destroy: () => Promise<void> };
  let result = "";
  try {
    const pdf = await loading.promise;
    for (let i = 1; i <= Math.min(80, pdf.numPages); i++) {
      const page = await pdf.getPage(i);
      const lines = new Map<number, string[]>();
      for (const it of (await page.getTextContent()).items) {
        if (!("str" in it)) continue;
        const y = it.transform[5];
        const key = Array.from(lines.keys()).find((v) => Math.abs(v - y) < 3) ?? y;
        if (!lines.has(key)) lines.set(key, []);
        lines.get(key)!.push(it.str);
      }
      result += "\n" + [...lines.values()].map((x) => x.join(" ")).join("\n");
      page.cleanup();
    }
  } finally {
    await loading.destroy();
  }
  return result;
}
