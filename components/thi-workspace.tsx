"use client"

import Link from "next/link"
import useSWR from "swr"
import { useState, type FormEvent, type ReactNode } from "react"
import { Activity, ArrowRight, Brain, Cable, ClipboardCheck, Database, FileCheck2, LockKeyhole, Microscope, Radio, ShieldCheck, Waves } from "lucide-react"
import { Card, PageHeader, Status } from "@/components/ui"

type ThiData = {
  access: "granted" | "not_assigned"
  role: string | null
  profileRole: string
  userId: string
  counts: { participants: number; consents: number; devices: number; sessions: number } | null
  participants: { id: string; participant_code: string; status: string }[]
  consents: { id: string; participant_id: string; purpose: string; status: string; consented_at: string }[]
  devices: { id: string; device_name: string; vendor: string; model: string; modality: string; status: string }[]
  sessions: { id: string; protocol: string; status: string; created_at: string; participant_id: string }[]
}

const fetcher = async (url: string): Promise<ThiData> => {
  const response = await fetch(url)
  const payload = await response.json()
  if (!response.ok) throw new Error(payload.error || "Unable to load THI workspace.")
  return payload
}

const modalities = [
  { name: "EEG", fullName: "Electroencephalography", description: "Scalp-recorded electrical potential signals. Preserve channel layout, sampling rate, reference configuration and acquisition metadata.", icon: Brain },
  { name: "Surface EMG", fullName: "Surface electromyography", description: "Muscle activity recorded at the skin. Keep units, electrode placement, muscle group and protocol metadata specific to each recording.", icon: Activity },
]

const pipeline = [
  { title: "Consent & purpose", detail: "Record the approved protocol, notice version, permitted purpose and withdrawal state.", icon: ClipboardCheck },
  { title: "Participant & device registry", detail: "Use pseudonymous participant codes and register the exact research equipment.", icon: Cable },
  { title: "Research session", detail: "Create a session only against an active consent and a registered device.", icon: Radio },
  { title: "Private signal storage", detail: "Raw files remain disabled until the dedicated secure upload workflow is validated.", icon: LockKeyhole },
  { title: "Quality & human review", detail: "Modality-specific processing and qualified review are later milestones.", icon: Microscope },
]

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block space-y-1.5"><span className="text-xs font-medium text-muted-foreground">{label}</span>{children}</label>
}
const inputClass = "min-h-10 w-full rounded-lg border bg-background px-3 py-2 text-sm outline-none focus:border-primary"
const buttonClass = "inline-flex min-h-10 items-center justify-center rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50"

export function ThiWorkspace() {
  const { data, error, isLoading, mutate } = useSWR<ThiData>("/api/thi", fetcher)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState("")
  const [failure, setFailure] = useState("")

  async function submit(event: FormEvent<HTMLFormElement>, action: string) {
    event.preventDefault()
    const form = event.currentTarget
    const values = Object.fromEntries(new FormData(form).entries())
    setBusy(true); setNotice(""); setFailure("")
    try {
      const response = await fetch("/api/thi", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...values, action }) })
      const payload = await response.json()
      if (!response.ok) throw new Error(payload.error || "The THI action could not be completed.")
      setNotice("Saved successfully. The research workspace has been updated.")
      form.reset()
      await mutate()
    } catch (err) {
      setFailure(err instanceof Error ? err.message : "The THI action could not be completed.")
    } finally {
      setBusy(false)
    }
  }

  async function withdraw(consentId: string) {
    setBusy(true); setNotice(""); setFailure("")
    try {
      const response = await fetch("/api/thi", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "withdraw_consent", consent_id: consentId }) })
      const payload = await response.json()
      if (!response.ok) throw new Error(payload.error || "Consent withdrawal could not be recorded.")
      setNotice("Consent withdrawal recorded. New sessions using this consent are blocked.")
      await mutate()
    } catch (err) {
      setFailure(err instanceof Error ? err.message : "Consent withdrawal could not be recorded.")
    } finally {
      setBusy(false)
    }
  }

  const role = data?.role
  const canResearch = role === "principal_investigator" || role === "researcher" || role === "data_steward"
  const canSteward = role === "principal_investigator" || role === "data_steward"
  const isOrgAdmin = data?.profileRole === "Owner" || data?.profileRole === "Admin"

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="TechUnifed Human Intelligence"
        title="EEG & EMG Research Workspace"
        subtitle="A consent-first workspace for pseudonymous participant records, research equipment, sessions and accountable access."
        action={<Link href="/settings" className="inline-flex min-h-10 items-center gap-2 rounded-lg border px-3 py-2 text-sm hover:border-primary"><ShieldCheck size={16}/> Workspace governance</Link>}
      />

      <Card className="border-primary/30 bg-primary/5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex gap-3">
            <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><Radio size={21}/></div>
            <div>
              <div className="flex flex-wrap items-center gap-2"><h2 className="font-semibold">Secure research foundation</h2><Status value="Metadata only"/></div>
              <p className="mt-1 max-w-3xl text-sm leading-6 text-muted-foreground">Participant codes, consent records, device registry, sessions and audit events are supported by the new data foundation. Raw signal uploads, live acquisition and signal processing remain disabled. No physiological measurements are collected here.</p>
            </div>
          </div>
          <span className="shrink-0 rounded-full border px-3 py-1.5 text-xs text-muted-foreground">No devices connected</span>
        </div>
      </Card>

      {notice && <div role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 px-4 py-3 text-sm">{notice}</div>}
      {failure && <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm">{failure}</div>}
      {isLoading && <Card><p className="text-sm text-muted-foreground">Loading secure THI workspace…</p></Card>}
      {error && <Card><p className="text-sm text-muted-foreground">{error.message}</p></Card>}

      {data?.access === "not_assigned" && (
        <Card>
          <div className="flex items-start gap-3">
            <LockKeyhole size={20} className="mt-0.5 text-primary"/>
            <div className="min-w-0 flex-1">
              <h2 className="font-semibold">THI research access has not been assigned</h2>
              <p className="mt-1 text-sm leading-6 text-muted-foreground">Being part of the organization does not automatically grant access to participant research data. An organization Owner or Admin must assign a specific THI role. Your account ID is shown below so an authorized administrator can assign the correct person.</p>
              <p className="mt-3 break-all rounded-lg bg-muted px-3 py-2 font-mono text-xs">{data.userId}</p>
              {isOrgAdmin && <form onSubmit={(event) => submit(event, "assign_member")} className="mt-4 grid gap-3 sm:grid-cols-[1fr_220px_auto]">
                <Field label="Team member user ID"><input className={inputClass} name="user_id" defaultValue={data.userId} required pattern="[0-9a-fA-F-]{36}" /></Field>
                <Field label="THI research role"><select className={inputClass} name="research_role" defaultValue="principal_investigator"><option value="principal_investigator">Principal investigator</option><option value="researcher">Researcher</option><option value="reviewer">Reviewer</option><option value="data_steward">Data steward</option></select></Field>
                <div className="flex items-end"><button className={buttonClass} disabled={busy}>Assign access</button></div>
              </form>}
              {!isOrgAdmin && <p className="mt-3 text-sm font-medium">Ask your organization Owner or Admin to assign your THI research role.</p>}
            </div>
          </div>
        </Card>
      )}

      {data?.access === "granted" && data.counts && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[
              ["Pseudonymous participants", data.counts.participants],
              ["Consent records", data.counts.consents],
              ["Registered devices", data.counts.devices],
              ["Research sessions", data.counts.sessions],
            ].map(([label, value]) => <Card key={String(label)}><p className="text-xs text-muted-foreground">{label}</p><p className="mt-2 text-2xl font-semibold tabular-nums">{value}</p></Card>)}
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <Status value={role === "principal_investigator" ? "Principal investigator" : role === "data_steward" ? "Data steward" : role === "researcher" ? "Researcher" : "Reviewer"}/>
            <span>Only assigned THI roles can access research metadata. Organization membership alone is insufficient.</span>
          </div>

          {canResearch && <div className="grid gap-4 xl:grid-cols-2">
            <Card>
              <h2 className="font-semibold">Register a participant</h2>
              <p className="mt-1 text-sm text-muted-foreground">Use a pseudonymous code only. Do not enter a participant’s name, email, phone number or other direct identifier.</p>
              <form onSubmit={(event) => submit(event, "create_participant")} className="mt-4 flex flex-col gap-3 sm:flex-row">
                <Field label="Pseudonymous participant code"><input className={inputClass} name="participant_code" placeholder="e.g. THI-P001" minLength={3} maxLength={64} required pattern="[A-Za-z0-9][A-Za-z0-9_-]{2,63}"/></Field>
                <div className="flex items-end"><button className={buttonClass} disabled={busy}>Add participant</button></div>
              </form>
            </Card>
            <Card>
              <h2 className="font-semibold">Register research device</h2>
              <p className="mt-1 text-sm text-muted-foreground">Register equipment metadata only. Registration does not connect or validate the hardware.</p>
              <form onSubmit={(event) => submit(event, "register_device")} className="mt-4 grid gap-3 sm:grid-cols-2">
                <Field label="Device name"><input className={inputClass} name="device_name" required maxLength={120}/></Field>
                <Field label="Modality"><select className={inputClass} name="modality"><option value="eeg">EEG</option><option value="semg">Surface EMG</option></select></Field>
                <Field label="Vendor"><input className={inputClass} name="vendor" required maxLength={120}/></Field>
                <Field label="Model"><input className={inputClass} name="model" required maxLength={120}/></Field>
                <Field label="Firmware version (optional)"><input className={inputClass} name="firmware_version" maxLength={80}/></Field>
                <Field label="Adapter version (optional)"><input className={inputClass} name="adapter_version" maxLength={80}/></Field>
                <div className="sm:col-span-2"><button className={buttonClass} disabled={busy || !canSteward}>Register device</button>{!canSteward && <p className="mt-2 text-xs text-muted-foreground">Only a Principal Investigator or Data Steward can register equipment.</p>}</div>
              </form>
            </Card>
          </div>}

          {canResearch && <Card>
            <h2 className="font-semibold">Record participant consent</h2>
            <p className="mt-1 text-sm text-muted-foreground">Record the consent notice version and exact research purpose. A session cannot be created without matching active consent.</p>
            <form onSubmit={(event) => submit(event, "record_consent")} className="mt-4 grid gap-3 sm:grid-cols-2">
              <Field label="Participant"><select className={inputClass} name="participant_id" required defaultValue=""><option value="" disabled>Select participant</option>{data.participants.filter((p) => p.status === "active").map((p) => <option key={p.id} value={p.id}>{p.participant_code}</option>)}</select></Field>
              <Field label="Protocol"><input className={inputClass} name="protocol" required maxLength={160} placeholder="Protocol reference"/></Field>
              <Field label="Consent notice version"><input className={inputClass} name="notice_version" required maxLength={80} placeholder="e.g. consent-v1.0"/></Field>
              <Field label="Permitted research purpose"><input className={inputClass} name="purpose" required minLength={10} maxLength={500} placeholder="Describe the consented purpose"/></Field>
              <div className="sm:col-span-2"><button className={buttonClass} disabled={busy || data.participants.length === 0}>Save consent record</button></div>
            </form>
          </Card>}

          {canResearch && <Card>
            <h2 className="font-semibold">Create a research session</h2>
            <p className="mt-1 text-sm text-muted-foreground">Sessions are tied to an active consent record and a registered device. The session purpose is taken directly from the selected consent.</p>
            <form onSubmit={(event) => submit(event, "create_session")} className="mt-4 grid gap-3 sm:grid-cols-3">
              <Field label="Active consent"><select className={inputClass} name="consent_id" required defaultValue=""><option value="" disabled>Select active consent</option>{data.consents.filter((c) => c.status === "active").map((c) => <option key={c.id} value={c.id}>{data.participants.find((p) => p.id === c.participant_id)?.participant_code || "Participant"} · {c.purpose.slice(0, 55)}</option>)}</select></Field>
              <Field label="Registered device"><select className={inputClass} name="device_id" required defaultValue=""><option value="" disabled>Select device</option>{data.devices.filter((d) => d.status !== "retired").map((d) => <option key={d.id} value={d.id}>{d.device_name} · {d.modality.toUpperCase()}</option>)}</select></Field>
              <Field label="Protocol"><input className={inputClass} name="protocol" required maxLength={160} placeholder="Protocol reference"/></Field>
              <div className="sm:col-span-3"><button className={buttonClass} disabled={busy || !data.consents.some((c) => c.status === "active") || data.devices.length === 0}>Create session</button></div>
            </form>
          </Card>}

          {isOrgAdmin && <Card>
            <h2 className="font-semibold">Assign THI access to a team member</h2>
            <p className="mt-1 text-sm text-muted-foreground">Only organization Owners and Admins can grant or change THI research roles. The member must already belong to this organization.</p>
            <form onSubmit={(event) => submit(event, "assign_member")} className="mt-4 grid gap-3 sm:grid-cols-[1fr_220px_auto]">
              <Field label="Team member user ID"><input className={inputClass} name="user_id" required pattern="[0-9a-fA-F-]{36}" placeholder="Supabase auth user UUID"/></Field>
              <Field label="THI research role"><select className={inputClass} name="research_role" defaultValue="researcher"><option value="principal_investigator">Principal investigator</option><option value="researcher">Researcher</option><option value="reviewer">Reviewer</option><option value="data_steward">Data steward</option></select></Field>
              <div className="flex items-end"><button className={buttonClass} disabled={busy}>Assign role</button></div>
            </form>
          </Card>}

          <div className="grid gap-4 xl:grid-cols-2">
            <Card>
              <div className="flex items-center gap-2"><Database size={18} className="text-primary"/><h2 className="font-semibold">Participant register</h2></div>
              <div className="mt-4 space-y-2">
                {data.participants.length ? data.participants.map((participant) => <div key={participant.id} className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5"><div><p className="text-sm font-medium">{participant.participant_code}</p><p className="text-xs text-muted-foreground">{participant.id}</p></div><Status value={participant.status === "active" ? "Active" : participant.status}/></div>) : <p className="text-sm text-muted-foreground">No participant records yet.</p>}
              </div>
            </Card>
            <Card>
              <div className="flex items-center gap-2"><Cable size={18} className="text-primary"/><h2 className="font-semibold">Registered equipment</h2></div>
              <div className="mt-4 space-y-2">
                {data.devices.length ? data.devices.map((device) => <div key={device.id} className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5"><div><p className="text-sm font-medium">{device.device_name}</p><p className="text-xs text-muted-foreground">{device.vendor} · {device.model} · {device.modality.toUpperCase()}</p></div><Status value={device.status === "registered" ? "Registered" : device.status}/></div>) : <p className="text-sm text-muted-foreground">No devices registered yet.</p>}
              </div>
            </Card>
            <Card>
              <div className="flex items-center gap-2"><FileCheck2 size={18} className="text-primary"/><h2 className="font-semibold">Consent register</h2></div>
              <div className="mt-4 space-y-3">
                {data.consents.length ? data.consents.map((consent) => <div key={consent.id} className="rounded-lg border p-3"><div className="flex items-center justify-between gap-2"><p className="text-xs font-medium">{data.participants.find((p) => p.id === consent.participant_id)?.participant_code || "Participant record"}</p><Status value={consent.status === "active" ? "Active" : "Withdrawn"}/></div><p className="mt-2 text-sm">{consent.purpose}</p>{consent.status === "active" && canSteward && <button type="button" onClick={() => withdraw(consent.id)} disabled={busy} className="mt-3 text-xs font-medium text-destructive underline">Record consent withdrawal</button>}</div>) : <p className="text-sm text-muted-foreground">No consent records yet.</p>}
              </div>
            </Card>
            <Card>
              <div className="flex items-center gap-2"><Waves size={18} className="text-primary"/><h2 className="font-semibold">Research sessions</h2></div>
              <div className="mt-4 space-y-2">
                {data.sessions.length ? data.sessions.map((session) => <div key={session.id} className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5"><div><p className="text-sm font-medium">{session.protocol}</p><p className="text-xs text-muted-foreground">{new Date(session.created_at).toLocaleString()}</p></div><Status value={session.status === "planned" ? "Planned" : session.status}/></div>) : <p className="text-sm text-muted-foreground">No research sessions yet. Session creation is available after participant consent and device registration.</p>}
              </div>
            </Card>
          </div>
        </>
      )}

      <div className="grid gap-6 xl:grid-cols-[1.2fr_.8fr]">
        <Card>
          <div className="flex items-center gap-2"><Waves size={18} className="text-primary"/><h2 className="font-semibold">Research data pipeline</h2></div>
          <p className="mt-1 text-sm text-muted-foreground">The controlled path for each research record.</p>
          <div className="mt-5 space-y-4">{pipeline.map((step,index) => { const Icon=step.icon; return <div className="flex gap-3" key={step.title}><div className="flex size-9 shrink-0 items-center justify-center rounded-lg border bg-muted/40 text-primary"><Icon size={17}/></div><div className="min-w-0 flex-1 border-b pb-4 last:border-0"><h3 className="text-sm font-medium">{index+1}. {step.title}</h3><p className="mt-1 text-sm leading-5 text-muted-foreground">{step.detail}</p></div></div>})}</div>
        </Card>
        <div className="space-y-4">
          <Card>
            <div className="flex items-center gap-2"><ShieldCheck size={18} className="text-primary"/><h2 className="font-semibold">Research safeguards</h2></div>
            <ul className="mt-3 space-y-2 text-sm leading-5 text-muted-foreground">
              <li>• Explicit, purpose-specific consent before sessions.</li>
              <li>• Explicit THI role assignment; organization membership alone grants no research access.</li>
              <li>• Pseudonymous participant codes; no direct identifiers in this registry.</li>
              <li>• Consent withdrawal blocks new research sessions.</li>
              <li>• Audit events are append-only and generated by database triggers.</li>
              <li>• No diagnosis, emotion, intent or employee-performance claims.</li>
            </ul>
          </Card>
          <Card>
            <div className="flex items-center gap-2"><LockKeyhole size={18} className="text-primary"/><h2 className="font-semibold">Not enabled in this release</h2></div>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">Raw signal file uploads, private object storage, live EEG/EMG connections, numerical preprocessing and derived signal visualisation are deliberately not available until their own security and validation tests pass.</p>
          </Card>
        </div>
      </div>
      <Card><div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div><h2 className="font-semibold">Next implementation milestone</h2><p className="mt-1 text-sm text-muted-foreground">Add private raw-signal object storage, upload validation and import adapters for a selected EEG and surface EMG device.</p></div><Link href="/about" className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-lg border px-3 py-2 text-sm hover:border-primary">About TechUnifedAIOS <ArrowRight size={15}/></Link></div></Card>
    </div>
  )
}
