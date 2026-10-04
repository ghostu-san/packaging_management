import { useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useApp } from '../../../context/AppContext';
import { formatDate, numberToWords } from '../../../lib/helpers';
import { ArrowLeft } from 'lucide-react';

export function ChallanPrintPage() {
  const { id } = useParams();
  const { orders, orderItems, customers, settings } = useApp();
  const order = orders.find((o: any) => o.id === id);
  const oItems = orderItems.filter((oi: any) => oi.order_id === id);
  const customer = order ? customers.find((c: any) => c.id === order.customer_id) : null;

  useEffect(() => {
    if (order) {
      const t = setTimeout(() => window.print(), 600);
      return () => clearTimeout(t);
    }
  }, [order]);

  if (!order) return <div className="p-6 text-slate-400">Order not found</div>;

  const freightLabel = order.freight_type === 'to_pay' ? 'To Pay' : order.freight_type === 'paid' ? 'Paid' : 'TBB';

  return (
    <div>
      <div className="no-print p-4 bg-white border-b border-slate-200">
        <Link to={`/orders/${id}`} className="flex items-center gap-1 text-[13px] text-slate-500 hover:text-[#2457ff]"><ArrowLeft size={15} /> Back to Order</Link>
      </div>
      <div className="challan-page mx-auto" style={{ width: '148mm', padding: '8mm', fontFamily: 'Inter, sans-serif', fontSize: '11px', color: '#000' }}>
        {/* Header */}
        <div style={{ borderBottom: '2px solid #000', paddingBottom: '6px', marginBottom: '6px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '9px' }}>
            <span>GST No.: {settings.gst_number || ''}</span>
            <span style={{ fontWeight: 600, fontSize: '13px' }}>Delivery Challan</span>
          </div>
          <div style={{ fontSize: '9px' }}>Mob.: {settings.mobile_1 || ''} / {settings.mobile_2 || ''}</div>
          <div style={{ textAlign: 'center', margin: '6px 0' }}>
            <div style={{ fontSize: '18px', fontWeight: 700, fontFamily: '"Fraunces", serif' }}>{settings.company_name || 'Vishal Brothers Pvt. Ltd.'}</div>
            <div style={{ fontSize: '10px' }}>{settings.address || ''}</div>
          </div>
        </div>

        {/* Order info */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '2px', borderBottom: '1px solid #000', paddingBottom: '6px', marginBottom: '6px', fontSize: '10.5px' }}>
          <div>D.C. No.: <strong>{order.dc_number}</strong></div>
          <div>Date: <strong>{formatDate(order.order_date)}</strong></div>
          <div>Party Name: <strong>{customer?.name || ''}</strong></div>
          <div>Mob No.: <strong>{customer?.mobile || ''}</strong></div>
          <div>Vehicle No.: <strong>{order.vehicle_number || ''}</strong></div>
          <div>Delivery at: <strong>{order.delivery_at || ''}</strong></div>
        </div>

        {/* Items table */}
        <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: '8px', fontSize: '10.5px' }}>
          <thead>
            <tr style={{ borderBottom: '1px solid #000', borderTop: '1px solid #000' }}>
              <th style={{ textAlign: 'left', padding: '4px 2px', fontWeight: 600 }}>Particular</th>
              <th style={{ textAlign: 'center', padding: '4px 2px', fontWeight: 600, width: '60px' }}>Capacity</th>
              <th style={{ textAlign: 'center', padding: '4px 2px', fontWeight: 600, width: '60px' }}>Bundles</th>
              <th style={{ textAlign: 'right', padding: '4px 2px', fontWeight: 600, width: '80px' }}>Total Bags</th>
            </tr>
          </thead>
          <tbody>
            {oItems.map((oi: any, idx: number) => (
              <tr key={oi.id} style={{ borderBottom: idx === oItems.length - 1 ? '1px solid #000' : '1px dashed #ccc' }}>
                <td style={{ padding: '4px 2px' }}>{oi.item_name_snapshot}</td>
                <td style={{ textAlign: 'center', padding: '4px 2px' }}>{oi.capacity || '—'}</td>
                <td style={{ textAlign: 'center', padding: '4px 2px' }}>{oi.bundles || '—'}</td>
                <td style={{ textAlign: 'right', padding: '4px 2px' }}>{oi.quantity}</td>
              </tr>
            ))}
            {/* Empty rows to fill space */}
            {Array.from({ length: Math.max(0, 8 - oItems.length) }).map((_, i) => (
              <tr key={`e${i}`} style={{ borderBottom: i === Math.max(0, 7 - oItems.length) ? '1px solid #000' : '1px dashed #eee' }}>
                <td style={{ padding: '4px 2px' }}>&nbsp;</td>
                <td></td><td></td><td></td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Freight */}
        {order.freight_amount > 0 && (
          <div style={{ borderBottom: '1px solid #000', paddingBottom: '6px', marginBottom: '8px', fontSize: '10.5px' }}>
            <strong>{freightLabel} Freight:</strong> {numberToWords(order.freight_amount)} (₹{order.freight_amount})
          </div>
        )}

        {/* Footer */}
        <div style={{ fontSize: '9.5px', lineHeight: '1.6', marginBottom: '16px' }}>
          <p>As per your order, We have dispatched above mentioned goods on your own risk and account.</p>
          <p>Received the above mentioned goods in good condition.</p>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px', fontSize: '10px', marginTop: '20px' }}>
          <div>
            <div style={{ marginBottom: '20px' }}>Receiver's Name: ____________________</div>
            <div style={{ marginBottom: '20px' }}>Receiver's Sign: ____________________</div>
            <div>Mobile No.: ____________________</div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ marginBottom: '20px' }}>Driver's Sign: ____________________</div>
            <div style={{ marginTop: '40px' }}>
              <div style={{ fontWeight: 600 }}>For, {settings.company_name || 'Vishal Brothers Pvt. Ltd.'}</div>
              <div style={{ marginTop: '30px' }}>____________________</div>
              <div style={{ fontSize: '9px' }}>Authorised Signatory</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
