import React from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, Cell } from 'recharts';

interface Product {
  name: string;
  current_stock: number;
  low_stock_threshold: number;
}

interface InventoryChartProps {
  products: Product[];
}

export const InventoryChart: React.FC<InventoryChartProps> = ({ products }) => {
  // Sort by highest stock first, take top 10 for readability
  const data = [...products]
    .sort((a, b) => b.current_stock - a.current_stock)
    .slice(0, 10)
    .map(p => ({
      name: p.name,
      stock: p.current_stock,
      threshold: p.low_stock_threshold,
      isLow: p.current_stock <= p.low_stock_threshold
    }));

  if (data.length === 0) {
    return (
      <div className="h-64 flex items-center justify-center text-on-surface-variant bg-surface-container-lowest rounded-lg border border-surface-variant">
        <p>No product data available for chart.</p>
      </div>
    );
  }

  return (
    <div className="h-80 w-full mt-4">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          margin={{
            top: 20,
            right: 30,
            left: 0,
            bottom: 5,
          }}
        >
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E2E9" />
          <XAxis 
            dataKey="name" 
            axisLine={false}
            tickLine={false}
            tick={{ fill: '#44474E', fontSize: 12 }}
            tickFormatter={(value) => value.length > 10 ? value.substring(0, 10) + '...' : value}
          />
          <YAxis 
            axisLine={false}
            tickLine={false}
            tick={{ fill: '#44474E', fontSize: 12 }}
          />
          <Tooltip 
            cursor={{ fill: 'rgba(74, 68, 88, 0.05)' }}
            contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06)' }}
          />
          <Legend wrapperStyle={{ paddingTop: '20px' }} />
          <Bar dataKey="stock" name="Current Stock" radius={[4, 4, 0, 0]}>
            {data.map((entry, index) => (
              <Cell key={`cell-${index}`} fill={entry.isLow ? '#BA1A1A' : '#4A4458'} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
};
