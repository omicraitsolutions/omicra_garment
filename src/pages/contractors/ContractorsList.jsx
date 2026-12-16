import { useState } from 'react';
import { LuHandshake, LuPhone, LuPlus } from 'react-icons/lu';
import { CONTRACTOR_FIELDS, RecordFormModal } from '../../components/EntityForms';
import {
  Badge, Button, EmptyState, ErrorState, PageHeader, PageLoader, SearchInput, Select, Toolbar,
} from '../../components/ui';
import { likeTerm, list } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { money, qty } from '../../lib/format';
import { useDebounced, useLoad } from '../../lib/hooks';
import { Link, useNavigate, useSearchParam } from '../../lib/router';

export default function ContractorsList() {
  const { can } = useAuth();
  const navigate = useNavigate();
  const fin = can('finance.view');
  const [search, setSearch] = useSearchParam('q', '');
  const [status, setStatus] = useSearchParam('status', 'active');
  const [open, setOpen] = useState(false);
  const term = useDebounced(search).trim();
  const { data, error, loading, reload } = useLoad(async () => {
    const [rows, dists, bal] = await Promise.all([
      list('contractors', (q) => {
        let x = q.order('name');
        if (status !== 'all') x = x.eq('is_active', status === 'active');
        if (term) x = x.or(`name.ilike.${likeTerm(term)},phone.ilike.${likeTerm(term)},contact_person.ilike.${likeTerm(term)}`);
        return x;
      }),
      list('v_distribution_summary', (q) => q.eq('status', 'active')),
      fin ? list('v_contractor_balances') : [],
    ]);
    const agg = {};
    dists.forEach((d) => {
      const a = (agg[d.contractor_id] ||= { issued: 0, received: 0, pending: 0, open: 0 });
      a.issued += d.issued_qty; a.received += d.received_qty; a.pending += d.pending_qty; if (d.pending_qty > 0) a.open += 1;
    });
    const bmap = Object.fromEntries(bal.map((b) => [b.contractor_id, b]));
    return rows.map((r) => ({ ...r, work: agg[r.id] || { issued: 0, received: 0, pending: 0, open: 0 }, bal: bmap[r.id] }));
  }, [term, status, fin]);

  return (
    <>
      <PageHeader title="Contractors" helpSection="contractors" subtitle="Outside contractors and own branches that receive stitching work"
        actions={can('people.manage') && <Button variant="primary" icon={LuPlus} onClick={() => setOpen(true)}>New contractor</Button>} />
      <Toolbar>
        <SearchInput value={search} onChange={setSearch} placeholder="Search contractors…" className="sm:w-80" />
        <Select value={status} onChange={(e) => setStatus(e.target.value)} className="sm:w-40" aria-label="Status">
          <option value="active">Active</option><option value="inactive">Inactive</option><option value="all">All</option>
        </Select>
      </Toolbar>
      {error ? <ErrorState error={error} onRetry={reload} /> : loading && !data ? <PageLoader /> : !data.length ? (
        <EmptyState icon={LuHandshake} title="No contractors found" action={can('people.manage') && <Button icon={LuPlus} onClick={() => setOpen(true)}>Add a contractor</Button>} />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {data.map((c) => (
            <Link key={c.id} to={`/contractors/${c.id}`} className="rounded-lg border border-line bg-white p-4 transition-colors hover:border-navy-300">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-slate-900">{c.name}</p>
                  <p className="flex items-center gap-1.5 text-[13px] text-slate-500"><LuPhone className="size-3.5" />{c.phone || 'No phone'}</p>
                </div>
                <div className="flex gap-1">
                  {c.kind === 'branch' && <Badge tone="navy">Branch</Badge>}
                  {!c.is_active && <Badge>Inactive</Badge>}
                </div>
              </div>
              <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-md bg-surface py-2"><p className="text-[11px] text-slate-500">Issued</p><p className="font-semibold num">{qty(c.work.issued)}</p></div>
                <div className="rounded-md bg-surface py-2"><p className="text-[11px] text-slate-500">Received</p><p className="font-semibold num">{qty(c.work.received)}</p></div>
                <div className="rounded-md bg-surface py-2"><p className="text-[11px] text-slate-500">Pending</p><p className={`font-semibold num ${c.work.pending ? 'text-amber-700' : ''}`}>{qty(c.work.pending)}</p></div>
              </div>
              {fin && c.bal && (
                <p className="mt-3 flex justify-between border-t border-line pt-3 text-[13px]">
                  <span className="text-slate-500">Outstanding</span><b className="num">{money(c.bal.outstanding)}</b>
                </p>
              )}
            </Link>
          ))}
        </div>
      )}
      <RecordFormModal open={open} onClose={() => setOpen(false)} table="contractors" entityLabel="Contractor" fields={CONTRACTOR_FIELDS} onSaved={(c) => navigate(`/contractors/${c.id}`)} />
    </>
  );
}
