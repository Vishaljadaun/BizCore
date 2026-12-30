import { useState, type FormEvent } from 'react';
import api from '../../api/axiosClient';
import { money, s, type Row } from './config';
import { errorText } from './errors';
import { button, Dialog, fieldClass, muted, primary } from './ui';

type DeliveryLine = {
  productId: string;
  productName: string;
  quantity: number;
  received: number;
  unitCost: number;
};

function orderLines(order: Row): DeliveryLine[] {
  return Array.isArray(order.lines) ? order.lines as DeliveryLine[] : [];
}

export function DeliveryProgress({ order }: { order: Row }) {
  const lines = orderLines(order);
  if (!lines.length || order.status === 'Draft' || order.status === 'Cancelled') return null;
  const complete = lines.filter(line => line.received >= line.quantity).length;
  const pending = lines.reduce((sum, line) =>
    sum + (line.quantity - line.received) * Math.round(line.unitCost * 100), 0);
  return (
    <section aria-label="Delivery progress" className="mt-4 rounded-xl bg-slate-50 p-4 dark:bg-slate-800/70">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">Delivery progress</h3>
        <span className={muted}>{complete} of {lines.length} lines complete</span>
      </div>
      <div className="mt-3 max-h-56 space-y-3 overflow-auto">
        {lines.map(line => (
          <div key={line.productId}>
            <div className="mb-1 flex flex-wrap justify-between gap-x-4 text-sm">
              <span className="min-w-0 break-words">{line.productName}</span>
              <span className="tabular-nums">{line.received} / {line.quantity} received</span>
            </div>
            <progress
              className="block h-2 w-full overflow-hidden rounded-full accent-emerald-600"
              value={line.received}
              max={line.quantity}
              aria-label={line.productName}
            />
          </div>
        ))}
      </div>
      <p className={`mt-3 ${muted}`}>Value still to arrive · {money(pending / 100)}</p>
    </section>
  );
}

type Props = { order: Row; close: () => void; saved: () => void };

export function DeliveryDialog({ order, close, saved }: Props) {
  const open = orderLines(order).filter(line => line.quantity > line.received);
  const [productId, setProductId] = useState(open[0]?.productId ?? '');
  const [quantity, setQuantity] = useState('');
  const [requestId] = useState(() => crypto.randomUUID());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const line = open.find(l => l.productId === productId);
  const units = Number(quantity);
  const remaining = line ? line.quantity - line.received : 0;
  const valid = Number.isInteger(units) && units > 0 && units <= remaining;
  const completes = open.length === 1 && valid && units === remaining;

  async function record(event: FormEvent) {
    event.preventDefault();
    if (!line || !valid || busy) return;
    setBusy(true);
    setError('');
    try {
      await api.post(`/operations/orders/${order.id}/receipts`, {
        productId, quantity: units, expectedReceived: line.received, requestId,
      });
      saved();
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog title={`Record delivery · ${s(order, 'number')}`} close={close} busy={busy}>
      <form onSubmit={record} className="space-y-5">
        <p className={muted}>Record one product at a time. Stock updates immediately. You cannot cancel an order after its first delivery.</p>
        <fieldset disabled={busy} className="space-y-4">
          <label className="block text-sm font-medium">Product received
            <select value={productId} className={fieldClass} onChange={e => {
              setProductId(e.target.value); setQuantity(''); setError('');
            }}>
              {open.map(item => <option key={item.productId} value={item.productId}>{item.productName}</option>)}
            </select>
          </label>
          <label className="block text-sm font-medium">Quantity delivered
            <input className={fieldClass} type="number" inputMode="numeric" required min={1}
              max={remaining} step={1} value={quantity} onChange={e => setQuantity(e.target.value)} />
          </label>
          <button type="button" className={button} onClick={() => setQuantity(String(remaining))}>
            Use remaining quantity ({remaining})
          </button>
        </fieldset>
        {line && <div aria-live="polite" className="rounded-xl bg-emerald-50 p-4 text-sm text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-100">
          <p className="font-semibold">{line.received} already received · {remaining} outstanding</p>
          {valid && <p className="mt-2">After this delivery · {remaining - units} outstanding on this line</p>}
          {valid && <p className="mt-2">{completes
            ? Number(order.total) > 0 ? `Completes this order and records one unpaid expense of ${money(Number(order.total))}.` : 'Completes this zero-cost order.'
            : 'The order stays open. The supplier expense posts after the last item arrives.'}</p>}
        </div>}
        {error && <p role="alert" className="text-sm text-red-600 dark:text-red-300">{error}</p>}
        <div className="flex flex-wrap justify-end gap-3">
          <button type="button" className={button} disabled={busy} onClick={close}>Cancel</button>
          <button className={primary} disabled={busy || !valid}>{busy ? 'Saving…' : 'Confirm delivery'}</button>
        </div>
      </form>
    </Dialog>
  );
}
