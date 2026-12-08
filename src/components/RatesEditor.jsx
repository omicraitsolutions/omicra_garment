import { useState } from 'react';
import { list, rpc } from '../lib/api';
import { dateTime, money } from '../lib/format';
import { useLoad } from '../lib/hooks';
import { Button, Card, DataTable, ErrorState, NumberInput, PageLoader, useToast } from './ui';

/**
 * Default rate per garment type for a contractor or employee. Every change
 * creates a new version; past distributions/work entries keep their own rate.
 */
export default function RatesEditor({ kind, ownerId, canEdit }) {
  const toast = useToast();
  const isEmp = kind === 'employee';
  const { data, error, loading, reload } = useLoad(async () => {
    const [types, current, history] = await Promise.all([
      list('garment_types', (q) => q.eq('is_active', true).order('sort_order').order('name')),
      list(isEmp ? 'v_employee_current_rates' : 'v_contractor_current_rates', (q) => q.eq(isEmp ? 'employee_id' : 'contractor_id', ownerId)),
      list(isEmp ? 'employee_rates' : 'contractor_rates', (q) => q.eq(isEmp ? 'employee_id' : 'contractor_id', ownerId).order('effective_from', { ascending: false }).limit(50)),
    ]);
    return { types, current: Object.fromEntries(current.map((c) => [c.garment_type_id, c])), history };
  }, [ownerId]);
  const [edits, setEdits] = useState({});
  const [saving, setSaving] = useState(null);
  if (loading && !data) return <PageLoader />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const name = (id) => data.types.find((t) => t.id === id)?.name || '—';

  const save = async (gt) => {
    setSaving(gt);
    try {
      await rpc(isEmp ? 'set_employee_rate' : 'set_contractor_rate', { [isEmp ? 'p_employee_id' : 'p_contractor_id']: ownerId, p_garment_type_id: gt, p_rate: Number(edits[gt]) });
      toast.success('Rate saved');
      setEdits((e) => { const n = { ...e }; delete n[gt]; return n; });
      reload({ silent: true });
    } catch (e) { toast.error(e); } finally { setSaving(null); }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title={isEmp ? 'Individual rates' : 'Default rates'} subtitle={isEmp ? 'Per piece, by garment type' : 'Fetched when distributing; can be overridden per challan'} padded={false}>
        <DataTable rowKey="id" rows={data.types} columns={[
          { key: 'name', header: 'Garment', render: (t) => <span className="font-medium">{t.name}</span> },
          { key: 'rate', header: 'Current rate', align: 'right', render: (t) => (data.current[t.id] ? money(data.current[t.id].rate) : <span className="text-slate-400">Not set</span>) },
          canEdit && { key: 'edit', header: 'New rate', align: 'right', render: (t) => (
            <div className="flex justify-end gap-1.5">
              <NumberInput value={edits[t.id] ?? ''} onChange={(v) => setEdits({ ...edits, [t.id]: v })} className="h-8 w-24" aria-label={`New rate ${t.name}`} />
              <Button size="sm" disabled={edits[t.id] === undefined || edits[t.id] === ''} loading={saving === t.id} onClick={() => save(t.id)}>Save</Button>
            </div>
          ) },
        ].filter(Boolean)} />
      </Card>
      <Card title="Rate history" padded={false}>
        <DataTable rows={data.history} empty="No rates recorded" columns={[
          { key: 'effective_from', header: 'From', render: (r) => dateTime(r.effective_from) },
          { key: 'g', header: 'Garment', render: (r) => name(r.garment_type_id) },
          { key: 'rate', header: 'Rate', align: 'right', render: (r) => money(r.rate) },
        ]} />
      </Card>
    </div>
  );
}
