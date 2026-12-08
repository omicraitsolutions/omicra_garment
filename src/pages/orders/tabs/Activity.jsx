import { useState } from 'react';
import { Card, SearchInput, Timeline } from '../../../components/ui';
import { dateTime } from '../../../lib/format';

export default function Activity({ detail }) {
  const [q, setQ] = useState('');
  const items = detail.activity
    .filter((a) => !q || `${a.summary} ${a.user_name}`.toLowerCase().includes(q.toLowerCase()))
    .map((a) => ({ ...a, when: dateTime(a.occurred_at) }));
  return (
    <Card title="Activity history" subtitle="Every recorded action on this order, newest first" actions={<SearchInput value={q} onChange={setQ} placeholder="Filter" className="w-56" />}>
      <Timeline items={items} />
    </Card>
  );
}
