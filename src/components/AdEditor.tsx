"use client";

import { useCallback, useEffect, useState } from "react";
import { budgetChars, type AdCue } from "@/lib/ad/cues";

/** Audio description cue editor (docs/AUDIO_DESCRIPTION.md). Finnish labels: operator tool for the church. */
export default function AdEditor({ projectId }: { projectId: string }) {
  const [cues, setCues] = useState<AdCue[]>([]);
  const [status, setStatus] = useState("");
  const [eventsJson, setEventsJson] = useState('[{"item":"Alkusoitto","atSeconds":2}]');
  const base = `/api/projects/${projectId}/ad`;

  const load = useCallback(async () => {
    const res = await fetch(base);
    if (res.ok) setCues(((await res.json()) as { cues: AdCue[] }).cues);
  }, [base]);
  useEffect(() => {
    void load();
  }, [load]);

  const update = (i: number, patch: Partial<AdCue>) => setCues((c) => c.map((cue, k) => (k === i ? { ...cue, ...patch } : cue)));

  async function save() {
    const res = await fetch(base, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ cues }) });
    const data = (await res.json()) as { error?: string; details?: string[] };
    setStatus(res.ok ? "Tallennettu." : `${data.error}: ${(data.details ?? []).join("; ")}`);
  }

  async function draft() {
    let events: unknown;
    try {
      events = JSON.parse(eventsJson);
    } catch {
      setStatus("Tapahtumat eivät ole kelvollista JSONia.");
      return;
    }
    const res = await fetch(`${base}/draft`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ events }) });
    const data = (await res.json()) as { cues?: AdCue[]; skipped?: string[]; error?: string };
    if (!res.ok || !data.cues) return setStatus(data.error ?? "Luonnos epäonnistui.");
    setCues(data.cues);
    setStatus(`Luonnos: ${data.cues.length} kuvausta${data.skipped?.length ? `, ohitettu: ${data.skipped.join(", ")}` : ""}. Tallenna, kun olet tarkistanut.`);
  }

  return (
    <main style={{ padding: 16, maxWidth: 1000 }}>
      <h1>Äänikuvaus</h1>
      <p>Kuvaus puhutaan vain puheen tauoilla. Merkkibudjetti arvioi, mahtuuko teksti tauon sisään (n. 14 merkkiä sekunnissa).</p>
      <details>
        <summary>Luonnos pirundownin tapahtumista</summary>
        <textarea value={eventsJson} onChange={(e) => setEventsJson(e.target.value)} rows={4} style={{ width: "100%" }} aria-label="Rundown-tapahtumat (JSON)" />
        <button onClick={draft}>Tee luonnos</button>
      </details>
      <table>
        <thead>
          <tr>
            <th>Alku (s)</th>
            <th>Viim. loppu (s)</th>
            <th>Teksti</th>
            <th>Budjetti</th>
            <th>Tila</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {cues.map((cue, i) => {
            const over = cue.text.length > budgetChars(cue);
            return (
              <tr key={i}>
                <td>
                  <input type="number" step="0.1" value={cue.startSeconds} onChange={(e) => update(i, { startSeconds: Number(e.target.value) })} style={{ width: 80 }} />
                </td>
                <td>
                  <input type="number" step="0.1" value={cue.maxEndSeconds} onChange={(e) => update(i, { maxEndSeconds: Number(e.target.value) })} style={{ width: 80 }} />
                </td>
                <td>
                  <textarea value={cue.text} onChange={(e) => update(i, { text: e.target.value, source: "operator" })} rows={2} style={{ width: 420 }} />
                </td>
                <td style={{ color: over ? "crimson" : undefined }}>
                  {cue.text.length}/{budgetChars(cue)}
                  {over ? " liian pitkä" : ""}
                </td>
                <td>
                  <select value={cue.status} onChange={(e) => update(i, { status: e.target.value as AdCue["status"] })}>
                    <option value="draft">luonnos</option>
                    <option value="approved">hyväksytty</option>
                  </select>
                </td>
                <td>
                  <button onClick={() => setCues((c) => c.filter((_, k) => k !== i))}>Poista</button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p>
        <button onClick={() => setCues((c) => [...c, { startSeconds: (c.at(-1)?.maxEndSeconds ?? 0) + 1, maxEndSeconds: (c.at(-1)?.maxEndSeconds ?? 0) + 8, text: "", source: "operator", status: "draft" }])}>Lisää kuvaus</button>{" "}
        <button onClick={save}>Tallenna</button> <a href={`${base}/export?format=vtt`}>Lataa VTT</a> <a href={`${base}/export?format=json`}>Lataa JSON</a>
      </p>
      <p role="status">{status}</p>
      <details>
        <summary>Äänitiedoston teko (palvelimella)</summary>
        <p>Hyväksy kuvaukset ja aja työkoneella (Piper-ääni asetettuna, <code>AD_TTS_MODEL_DIR</code>):</p>
        <pre>npm run ad:render -- --project {projectId} --out ./ad-out</pre>
        <p>Kansioon tulee ad.m4a, ad.wav, cues.vtt, cues.json ja UPLOAD.md. Ylipitkistä kuvauksista tulee virhe: lyhennä teksti.</p>
      </details>
    </main>
  );
}
