import { useState, type FormEvent } from 'react'
import { ArrowUpRight, PackageCheck } from 'lucide-react'
import { useNavigate } from '@tanstack/react-router'

export function TrackLookup({ compact = false }: { compact?: boolean }) {
  const [reference, setReference] = useState('')
  const navigate = useNavigate()
  function submit(event: FormEvent) {
    event.preventDefault()
    if (reference.trim()) void navigate({ to: '/track', search: { ref: reference.trim().toUpperCase() } })
  }
  return <form className={`track-lookup ${compact ? 'compact' : ''}`} onSubmit={submit}>
    {!compact && <div className="track-lookup-icon"><PackageCheck size={22} /></div>}
    <label><span>{compact ? 'Track your order' : 'Already ordered? Find your parcel.'}</span><input aria-label="Order reference" placeholder="Enter your QLH reference" value={reference} onChange={(event) => setReference(event.target.value)} /></label>
    <button className="button button-dark" type="submit">Track order <ArrowUpRight size={16} /></button>
  </form>
}
