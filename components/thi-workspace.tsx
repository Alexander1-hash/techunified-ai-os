import Link from "next/link"
import { Activity, ArrowRight, Brain, Cable, ClipboardCheck, Database, FileCheck2, LockKeyhole, Microscope, Radio, ShieldCheck, Waves } from "lucide-react"
import { Card, PageHeader, Status } from "@/components/ui"

const modalities = [
  { name: "EEG", fullName: "Electroencephalography", description: "Scalp-recorded electrical potential signals. The workspace will preserve channel layout, sampling rate, reference configuration and acquisition metadata.", icon: Brain },
  { name: "Surface EMG", fullName: "Surface electromyography", description: "Muscle activity recorded at the skin. Signal units, electrode placement, muscle group and protocol metadata remain specific to each recording.", icon: Activity },
]

const pipeline = [
  { title: "Consent & purpose", detail: "Confirm participant consent, protocol, permitted use and retention before any collection.", icon: ClipboardCheck },
  { title: "Device & import", detail: "Register compatible equipment and validate its source format and metadata.", icon: Cable },
  { title: "Private signal storage", detail: "Keep original recordings private, immutable and linked to a source checksum.", icon: LockKeyhole },
  { title: "Quality & processing", detail: "Run modality-specific checks and versioned processing with traceable provenance.", icon: Waves },
  { title: "Human review", detail: "Present descriptive results, quality flags and limitations for qualified review.", icon: Microscope },
]

export function ThiWorkspace() {
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="TechUnifed Human Intelligence"
        title="EEG & EMG Research Workspace"
        subtitle="A consent-first environment for physiological signal research, secure recordings and transparent signal-quality review."
        action={<Link href="/settings" className="inline-flex min-h-10 items-center gap-2 rounded-lg border px-3 py-2 text-sm hover:border-primary"><ShieldCheck size={16}/> Workspace governance</Link>}
      />

      <Card className="border-primary/30 bg-primary/5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex gap-3">
            <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><Radio size={21}/></div>
            <div>
              <div className="flex flex-wrap items-center gap-2"><h2 className="font-semibold">Research foundation</h2><Status value="Foundation"/></div>
              <p className="mt-1 max-w-3xl text-sm leading-6 text-muted-foreground">The THI workspace is now part of the application. Device connections, participant records, consent capture, signal uploads and processing are not enabled yet. No physiological data is being collected here.</p>
            </div>
          </div>
          <span className="shrink-0 rounded-full border px-3 py-1.5 text-xs text-muted-foreground">No devices connected</span>
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        {modalities.map(({name,fullName,description,icon:Icon}) => (
          <Card key={name} className="card-hover">
            <div className="flex items-start justify-between gap-3">
              <div className="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary"><Icon size={20}/></div>
              <Status value="Not connected"/>
            </div>
            <h2 className="mt-4 text-lg font-semibold">{name}</h2>
            <p className="text-xs text-primary">{fullName}</p>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">{description}</p>
          </Card>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.2fr_.8fr]">
        <Card>
          <div className="flex items-center gap-2"><Waves size={18} className="text-primary"/><h2 className="font-semibold">Research data pipeline</h2></div>
          <p className="mt-1 text-sm text-muted-foreground">The intended path for every recording. Each stage must be verified before real participant data is accepted.</p>
          <div className="mt-5 space-y-4">
            {pipeline.map((step,index) => {
              const Icon=step.icon
              return <div className="flex gap-3" key={step.title}>
                <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border bg-muted/40 text-primary"><Icon size={17}/></div>
                <div className="min-w-0 flex-1 border-b pb-4 last:border-0">
                  <div className="flex flex-wrap items-center gap-2"><h3 className="text-sm font-medium">{index+1}. {step.title}</h3><span className="text-[11px] text-muted-foreground">Planned</span></div>
                  <p className="mt-1 text-sm leading-5 text-muted-foreground">{step.detail}</p>
                </div>
              </div>
            })}
          </div>
        </Card>

        <div className="space-y-4">
          <Card>
            <div className="flex items-center gap-2"><Database size={18} className="text-primary"/><h2 className="font-semibold">Data readiness</h2></div>
            <div className="mt-4 space-y-3">
              {[
                ["Participant & consent records","Not implemented"],
                ["Device registry & adapters","Not implemented"],
                ["Private raw-signal storage","Not implemented"],
                ["Signal processing & quality checks","Not implemented"],
                ["Audit, retention & withdrawal","Not implemented"],
              ].map(([label,value])=><div key={label} className="flex items-start justify-between gap-3 border-b pb-3 last:border-0 last:pb-0"><span className="text-sm">{label}</span><span className="shrink-0 text-xs text-muted-foreground">{value}</span></div>)}
            </div>
          </Card>
          <Card>
            <div className="flex items-center gap-2"><FileCheck2 size={18} className="text-primary"/><h2 className="font-semibold">Research safeguards</h2></div>
            <ul className="mt-3 space-y-2 text-sm leading-5 text-muted-foreground">
              <li>• Explicit, purpose-specific informed consent.</li>
              <li>• Organization and assigned-research-role isolation.</li>
              <li>• Private recordings with controlled access and deletion.</li>
              <li>• Separate EEG and EMG validation and provenance.</li>
              <li>• Descriptive research only; no diagnosis or employee scoring.</li>
            </ul>
          </Card>
        </div>
      </div>

      <Card>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div><h2 className="font-semibold">Next implementation milestone</h2><p className="mt-1 text-sm text-muted-foreground">Build the secure participant, consent, device and session data foundation before enabling uploads or live acquisition.</p></div>
          <Link href="/about" className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-lg border px-3 py-2 text-sm hover:border-primary">About TechUnifedAIOS <ArrowRight size={15}/></Link>
        </div>
      </Card>
    </div>
  )
}
