"use client"

import { useMemo, useState } from "react"
import { ArrowUpRight, Search, ShoppingBag, Sparkles } from "lucide-react"
import { PageHeader, Card } from "@/components/ui"

const AMAZON_TAG = "goatresume-20"

const categories = [
  { name: "Electronics & Tech", query: "electronics technology gadgets" },
  { name: "Beauty & Skincare", query: "beauty skincare" },
  { name: "Fashion & Accessories", query: "fashion accessories" },
  { name: "Home & Kitchen", query: "home kitchen essentials" },
  { name: "Fitness & Wellness", query: "fitness wellness equipment" },
  { name: "Books & Learning", query: "books learning" },
  { name: "Office & Productivity", query: "office productivity supplies" },
  { name: "Gaming", query: "gaming accessories" },
  { name: "Baby & Family", query: "baby family essentials" },
  { name: "Pet Supplies", query: "pet supplies" },
]

function amazonSearchUrl(query: string) {
  const url = new URL("https://www.amazon.com/s")
  url.searchParams.set("k", query)
  url.searchParams.set("tag", AMAZON_TAG)
  return url.toString()
}

export default function ShoppingIntelligencePage() {
  const [query, setQuery] = useState("")
  const searchUrl = useMemo(
    () => (query.trim() ? amazonSearchUrl(query.trim()) : ""),
    [query],
  )

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Commerce discovery"
        title="AI Shopping Intelligence"
        subtitle="Explore Amazon product categories and continue shopping on Amazon through our affiliate links."
      />

      <Card className="overflow-hidden">
        <div className="grid gap-6 p-5 sm:p-7 lg:grid-cols-[1.2fr_.8fr] lg:items-center">
          <div>
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs text-muted-foreground">
              <Sparkles size={14} /> Product discovery
            </div>
            <h2 className="max-w-xl text-2xl font-semibold tracking-tight sm:text-3xl">
              Find products for the way you work and live.
            </h2>
            <p className="mt-3 max-w-xl text-sm leading-6 text-muted-foreground">
              Search Amazon or start with a category. Product availability,
              descriptions, prices and checkout are provided by Amazon.
            </p>
            <form
              className="mt-5 flex flex-col gap-2 sm:flex-row"
              onSubmit={(event) => {
                event.preventDefault()
                if (searchUrl) window.open(searchUrl, "_blank", "noopener,noreferrer")
              }}
            >
              <label className="flex min-h-12 flex-1 items-center gap-2 rounded-lg border bg-background px-3">
                <Search size={17} className="shrink-0 text-muted-foreground" />
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="What are you looking for?"
                  aria-label="Search Amazon products"
                  className="min-w-0 flex-1 bg-transparent text-sm outline-none"
                />
              </label>
              <button
                type="submit"
                disabled={!query.trim()}
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-primary px-5 text-sm font-medium text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50"
              >
                Search Amazon <ArrowUpRight size={16} />
              </button>
            </form>
          </div>
          <div className="rounded-2xl border bg-muted/40 p-5">
            <div className="flex size-11 items-center justify-center rounded-xl border bg-background">
              <ShoppingBag size={21} />
            </div>
            <h3 className="mt-4 font-semibold">Shop with confidence</h3>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              Compare options on Amazon, review current seller information and
              check the latest price before purchasing.
            </p>
            <p className="mt-4 text-xs leading-5 text-muted-foreground">
              We do not process payments or fulfil orders. Selecting a product
              opens Amazon in a new tab.
            </p>
          </div>
        </div>
      </Card>

      <section className="space-y-3">
        <div>
          <h2 className="text-lg font-semibold">Explore categories</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Choose a category to see matching products on Amazon.
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {categories.map((category) => (
            <a
              key={category.name}
              href={amazonSearchUrl(category.query)}
              target="_blank"
              rel="sponsored nofollow noopener noreferrer"
              className="group flex min-h-16 items-center justify-between rounded-xl border bg-card px-4 py-3 transition hover:border-primary/50 hover:bg-muted/50"
            >
              <span className="text-sm font-medium">{category.name}</span>
              <ArrowUpRight
                size={16}
                className="text-muted-foreground transition group-hover:text-primary"
              />
            </a>
          ))}
        </div>
      </section>

      <Card>
        <p className="text-xs leading-5 text-muted-foreground">
          As an Amazon Associate I earn from qualifying purchases. This page
          contains affiliate links. We may earn a commission when you make a
          qualifying purchase through these links, at no additional cost to you.
          Amazon and the Amazon logo are trademarks of Amazon.com, Inc. or its
          affiliates.
        </p>
      </Card>
    </div>
  )
}
