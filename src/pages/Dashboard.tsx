import React, { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { AlertTriangle, Package, TrendingDown, ArrowRight, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { generateInventoryInsights } from '../lib/ai';
import { InventoryChart } from '../components/InventoryChart';
import toast from 'react-hot-toast';

export const Dashboard: React.FC = () => {
  const { orgId, role, authError } = useAuth();
  const [stats, setStats] = useState({ totalProducts: 0, lowStock: 0, outOfStock: 0 });
  const [recentAlerts, setRecentAlerts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [aiInsights, setAiInsights] = useState<string[]>([]);
  const [loadingInsights, setLoadingInsights] = useState(false);

  // Store raw products data for AI
  const [productsData, setProductsData] = useState<any[]>([]);

  useEffect(() => {
    if (!orgId) {
      console.error("Dashboard: orgId is null!");
      setLoading(false);
      return;
    }

    const fetchDashboardData = async () => {
      try {
        // Fetch product stats
        const { data: products, error: productsError } = await supabase
          .from('products')
          .select('current_stock, low_stock_threshold')
          .eq('org_id', orgId);

        if (!productsError && products) {
          setProductsData(products);
          const totalProducts = products.length;
          const outOfStock = products.filter(p => p.current_stock === 0).length;
          const lowStock = products.filter(p => p.current_stock > 0 && p.current_stock <= p.low_stock_threshold).length;
          setStats({ totalProducts, lowStock, outOfStock });
        }

        // Fetch recent unread alerts
        const { data: alerts, error: alertsError } = await supabase
          .from('alerts')
          .select('*')
          .eq('org_id', orgId)
          .eq('is_read', false)
          .order('created_at', { ascending: false })
          .limit(5);

        if (!alertsError && alerts) {
          setRecentAlerts(alerts);
        }
      } catch (err) {
        console.error('Error fetching dashboard data:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchDashboardData();

    const productsChannel = supabase
      .channel('dashboard_products_changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'products', filter: `org_id=eq.${orgId}` }, () => {
        fetchDashboardData();
      })
      .subscribe();

    const alertsChannel = supabase
      .channel('dashboard_alerts_changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'alerts', filter: `org_id=eq.${orgId}` }, () => {
        fetchDashboardData();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(productsChannel);
      supabase.removeChannel(alertsChannel);
    };
  }, [orgId]);

  if (loading) return <div className="p-6">Loading dashboard...</div>;
  if (!orgId) return (
    <div className="p-6">
      <div className="bg-error-container text-on-error-container p-4 rounded-md shadow-sm border border-error max-w-lg mx-auto mt-10">
        <h2 className="text-lg font-bold mb-2">Error Loading Organization</h2>
        <p className="mb-2">We could not load your organization data. This usually means your account isn't linked to an organization yet.</p>
        {authError && <p className="font-mono text-sm bg-black/10 p-2 rounded mb-4">Detail: {authError}</p>}
        <p>Please try <strong>refreshing the page</strong>, or sign out and sign in again.</p>
      </div>
    </div>
  );

  const handleGenerateInsights = async () => {
    setLoadingInsights(true);
    const toastId = toast.loading('Gemini is analyzing your inventory...');
    try {
      const text = await generateInventoryInsights(productsData, recentAlerts);
      // Clean up the text and split by newlines or bullet points
      const points = (text as string).split('\n').map((p: string) => p.replace(/^- /, '').trim()).filter((p: string) => p.length > 0);
      setAiInsights(points);
      toast.success('Insights generated!', { id: toastId });
    } catch (error: any) {
      toast.error(error.message || 'Failed to generate insights', { id: toastId });
    } finally {
      setLoadingInsights(false);
    }
  };

  return (
    <div className="p-6 md:p-8 max-w-[1440px] mx-auto">
      <div className="mb-8 flex justify-between items-end">
        <div>
          <h1 className="text-headline-lg font-display text-primary mb-2">Dashboard</h1>
          <p className="text-body-lg text-on-surface-variant">Welcome back. Here's what's happening with your inventory.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
        <div className="bg-white p-6 rounded-xl shadow-level-2 border border-surface-variant">
          <div className="flex items-center gap-4 mb-4">
            <div className="h-10 w-10 bg-primary-container text-on-primary-container rounded-lg flex items-center justify-center">
              <Package size={20} />
            </div>
            <h3 className="text-title-md text-on-surface">Total Products</h3>
          </div>
          <p className="text-display-lg text-primary">{stats.totalProducts}</p>
        </div>

        <div className="bg-white p-6 rounded-xl shadow-level-2 border border-surface-variant relative overflow-hidden">
          <div className="absolute top-0 right-0 h-full w-2 bg-tertiary"></div>
          <div className="flex items-center gap-4 mb-4">
            <div className="h-10 w-10 bg-tertiary-container text-on-tertiary-container rounded-lg flex items-center justify-center">
              <TrendingDown size={20} />
            </div>
            <h3 className="text-title-md text-on-surface">Low Stock</h3>
          </div>
          <p className="text-display-lg text-on-surface">{stats.lowStock}</p>
        </div>

        <div className="bg-white p-6 rounded-xl shadow-level-2 border border-surface-variant relative overflow-hidden">
          <div className="absolute top-0 right-0 h-full w-2 bg-error"></div>
          <div className="flex items-center gap-4 mb-4">
            <div className="h-10 w-10 bg-error-container text-on-error-container rounded-lg flex items-center justify-center">
              <AlertTriangle size={20} />
            </div>
            <h3 className="text-title-md text-on-surface">Out of Stock</h3>
          </div>
          <p className="text-display-lg text-on-surface">{stats.outOfStock}</p>
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-level-2 border border-surface-variant p-6 mb-8">
        <h2 className="text-title-md text-primary mb-2">Top Stock Levels</h2>
        <InventoryChart products={productsData} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white rounded-xl shadow-level-2 border border-surface-variant p-6">
          <div className="flex justify-between items-center mb-6">
            <h2 className="text-title-md text-primary flex items-center gap-2">
              <Sparkles size={20} className="text-tertiary" />
              AI Inventory Insights
            </h2>
            <button 
              onClick={handleGenerateInsights}
              disabled={loadingInsights}
              className="text-sm font-medium bg-tertiary-container hover:bg-tertiary/20 text-on-tertiary-container px-3 py-1.5 rounded-lg transition-colors flex items-center gap-2 disabled:opacity-50"
            >
              {loadingInsights ? 'Analyzing...' : aiInsights.length > 0 ? 'Refresh Insights' : 'Generate Insights'}
            </button>
          </div>
          
          {aiInsights.length === 0 ? (
            <div className="text-center py-8 text-on-surface-variant bg-surface-container-low rounded-lg">
              <p>Click "Generate Insights" to let Gemini analyze your stock data.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {aiInsights.map((insight, idx) => (
                <div key={idx} className="flex items-start gap-4 p-4 bg-primary/5 border border-primary/20 rounded-lg">
                  <div className="mt-1 h-6 w-6 rounded-full bg-primary/20 text-primary flex items-center justify-center font-bold text-xs shrink-0">
                    {idx + 1}
                  </div>
                  <div>
                    <p className="text-body-sm font-medium text-on-surface">{insight}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-2 bg-white rounded-xl shadow-level-2 border border-surface-variant p-6">
          <div className="flex justify-between items-center mb-6">
            <h2 className="text-title-md text-primary">Recent Alerts</h2>
            <button className="text-sm font-medium text-primary hover:underline">Mark all as read</button>
          </div>
          
          {recentAlerts.length === 0 ? (
            <div className="text-center py-8 text-on-surface-variant bg-surface-container-low rounded-lg">
              <p>No active alerts. Your inventory is healthy!</p>
            </div>
          ) : (
            <div className="space-y-4">
              {recentAlerts.map(alert => (
                <div key={alert.id} className="flex items-start gap-4 p-4 border border-outline-variant rounded-lg">
                  <div className={`mt-1 h-8 w-8 rounded flex items-center justify-center ${alert.type === 'out_of_stock' ? 'bg-error-container text-on-error-container' : 'bg-tertiary-container text-on-tertiary-container'}`}>
                    <AlertTriangle size={16} />
                  </div>
                  <div>
                    <p className="text-body-sm font-medium text-on-surface">{alert.message}</p>
                    <p className="text-xs text-on-surface-variant mt-1">{new Date(alert.created_at).toLocaleString()}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white rounded-xl shadow-level-2 border border-surface-variant p-6 flex flex-col">
          <h2 className="text-title-md text-primary mb-6">Quick Actions</h2>
          <div className="flex-1 space-y-3">
            {role === 'admin' && (
              <Link to="/products" className="flex items-center justify-between w-full p-4 border border-outline-variant rounded-lg hover:border-primary hover:bg-surface-container-low transition-colors group">
                <span className="font-medium text-on-surface group-hover:text-primary">Manage Products</span>
                <ArrowRight size={18} className="text-on-surface-variant group-hover:text-primary" />
              </Link>
            )}
            <Link to="/activity" className="flex items-center justify-between w-full p-4 border border-outline-variant rounded-lg hover:border-primary hover:bg-surface-container-low transition-colors group">
              <span className="font-medium text-on-surface group-hover:text-primary">View Activity Log</span>
              <ArrowRight size={18} className="text-on-surface-variant group-hover:text-primary" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};
