import React, { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { List, Download } from 'lucide-react';

export const Activity: React.FC = () => {
  const { orgId } = useAuth();
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!orgId) return;

    const fetchLogs = async () => {
      try {
        const { data, error } = await supabase
          .from('stock_adjustments')
          .select(`
            *,
            products (name, sku),
            users (email, full_name)
          `)
          .eq('org_id', orgId)
          .order('created_at', { ascending: false });

        if (!error && data) {
          setLogs(data);
        }
      } catch (err) {
        console.error('Error fetching activity logs:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchLogs();

    const channel = supabase
      .channel('activity_logs_changes')
      .on('postgres_changes', { 
        event: '*', 
        schema: 'public', 
        table: 'stock_adjustments', 
        filter: `org_id=eq.${orgId}` 
      }, () => {
        fetchLogs();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [orgId]);

  const handleExportCSV = () => {
    if (logs.length === 0) return;
    
    const headers = ['Date & Time', 'Product Name', 'SKU', 'User', 'Reason', 'Quantity', 'Balance'];
    const csvContent = [
      headers.join(','),
      ...logs.map(log => {
        const date = new Date(log.created_at).toLocaleString().replace(/,/g, '');
        const productName = `"${(log.products?.name || '').replace(/"/g, '""')}"`;
        const sku = `"${(log.products?.sku || '').replace(/"/g, '""')}"`;
        const user = `"${(log.users?.full_name || log.users?.email || '').replace(/"/g, '""')}"`;
        const reason = `"${log.reason}"`;
        const qty = log.adjustment_quantity;
        const balance = log.new_stock;
        
        return [date, productName, sku, user, reason, qty, balance].join(',');
      })
    ].join('\n');
    
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `activity_export_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="p-6 md:p-8 max-w-[1440px] mx-auto">
      <div className="mb-8 flex justify-between items-end">
        <div>
          <h1 className="text-headline-lg font-display text-primary mb-2">Activity Log</h1>
          <p className="text-body-lg text-on-surface-variant">Immutable audit trail of all stock movements and adjustments.</p>
        </div>
        <button 
          onClick={handleExportCSV}
          disabled={logs.length === 0 || loading}
          className="bg-surface-container hover:bg-surface-container-high text-primary font-medium py-2 px-4 rounded-md transition-colors flex items-center gap-2 shadow-sm border border-outline-variant disabled:opacity-50"
        >
          <Download size={20} />
          Export CSV
        </button>
      </div>

      <div className="bg-white rounded-xl shadow-level-2 border border-surface-variant overflow-hidden">
        <div className="p-4 border-b border-surface-variant bg-surface-bright flex items-center gap-3">
          <List size={20} className="text-primary" />
          <h2 className="text-title-md text-on-surface">Recent Stock Movements</h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-surface-container-low text-on-surface-variant text-label-caps border-b border-surface-variant">
                <th className="px-6 py-3 font-semibold">Date & Time</th>
                <th className="px-6 py-3 font-semibold">Product</th>
                <th className="px-6 py-3 font-semibold">User</th>
                <th className="px-6 py-3 font-semibold">Reason</th>
                <th className="px-6 py-3 font-semibold text-right">Qty</th>
                <th className="px-6 py-3 font-semibold text-right">Balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-variant">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-on-surface-variant">Loading activity logs...</td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-on-surface-variant">No activity logs found.</td>
                </tr>
              ) : (
                logs.map(log => (
                  <tr key={log.id} className="hover:bg-surface-container-lowest transition-colors">
                    <td className="px-6 py-4 text-sm text-on-surface-variant whitespace-nowrap">
                      {new Date(log.created_at).toLocaleString()}
                    </td>
                    <td className="px-6 py-4">
                      <div className="font-medium text-on-surface">{log.products?.name}</div>
                      <div className="text-xs font-mono text-on-surface-variant">{log.products?.sku}</div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="text-sm text-on-surface">{log.users?.full_name || log.users?.email}</div>
                    </td>
                    <td className="px-6 py-4 text-sm text-on-surface">
                      <span className="bg-surface-container px-2 py-1 rounded-md text-xs">{log.reason}</span>
                    </td>
                    <td className={`px-6 py-4 text-right font-mono font-medium ${log.adjustment_quantity > 0 ? 'text-primary' : 'text-error'}`}>
                      {log.adjustment_quantity > 0 ? '+' : ''}{log.adjustment_quantity}
                    </td>
                    <td className="px-6 py-4 text-right font-mono text-on-surface-variant">
                      {log.new_stock}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
