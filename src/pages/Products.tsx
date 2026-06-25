import React, { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { Plus, Search, Package, Save, X, Edit2, Trash2, Sparkles, Image as ImageIcon, Upload } from 'lucide-react';
import toast from 'react-hot-toast';
import { generateProductDetails } from '../lib/ai';

export const Products: React.FC = () => {
  const { orgId, role } = useAuth();
  const [products, setProducts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<any>(null);
  
  // Form State
  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [description, setDescription] = useState('');
  const [threshold, setThreshold] = useState(10);
  const [imageUrl, setImageUrl] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGeneratingAI, setIsGeneratingAI] = useState(false);

  // Stock Adjustment State
  const [isAdjustOpen, setIsAdjustOpen] = useState(false);
  const [adjustProduct, setAdjustProduct] = useState<any>(null);
  const [adjustQuantity, setAdjustQuantity] = useState(0);
  const [adjustReason, setAdjustReason] = useState('Restock');

  useEffect(() => {
    fetchProducts();
    if (!orgId) return;

    const channel = supabase
      .channel('products_changes')
      .on('postgres_changes', { 
        event: '*', 
        schema: 'public', 
        table: 'products', 
        filter: `org_id=eq.${orgId}` 
      }, () => {
        fetchProducts();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [orgId]);

  const fetchProducts = async () => {
    if (!orgId) return;
    setLoading(true);
    const { data, error } = await supabase
      .from('products')
      .select('*')
      .eq('org_id', orgId)
      .order('name');
    
    if (!error && data) {
      setProducts(data);
    }
    setLoading(false);
  };

  const handleOpenModal = (product: any = null) => {
    if (product) {
      setEditingProduct(product);
      setName(product.name);
      setSku(product.sku);
      setDescription(product.description || '');
      setThreshold(product.low_stock_threshold);
      setImageUrl(product.image_url || '');
      setImageFile(null);
    } else {
      setEditingProduct(null);
      setName('');
      setSku('');
      setDescription('');
      setThreshold(10);
      setImageUrl('');
      setImageFile(null);
    }
    setFormError('');
    setIsModalOpen(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setFormError('');

    try {
      let finalImageUrl = imageUrl;
      if (imageFile) {
        setUploadingImage(true);
        const fileExt = imageFile.name.split('.').pop();
        const fileName = `${Date.now()}-${Math.random().toString(36).substring(2)}.${fileExt}`;
        const filePath = `${orgId}/${fileName}`;
        
        const { error: uploadError } = await supabase.storage
          .from('product-images')
          .upload(filePath, imageFile);
          
        if (uploadError) throw uploadError;
        
        const { data: { publicUrl } } = supabase.storage
          .from('product-images')
          .getPublicUrl(filePath);
          
        finalImageUrl = publicUrl;
        setUploadingImage(false);
      }

      if (editingProduct) {
        const { error } = await supabase
          .from('products')
          .update({ name, sku, description, low_stock_threshold: threshold, image_url: finalImageUrl, updated_at: new Date().toISOString() })
          .eq('id', editingProduct.id)
          .eq('org_id', orgId);
        if (error) throw error;
        toast.success('Product updated successfully!');
      } else {
        const { error } = await supabase
          .from('products')
          .insert([{ org_id: orgId, name, sku, description, low_stock_threshold: threshold, image_url: finalImageUrl }]);
        if (error) throw error;
        toast.success('Product added successfully!');
      }
      setIsModalOpen(false);
      fetchProducts();
    } catch (err: any) {
      setFormError(err.message || 'Error saving product');
      toast.error('Error saving product');
    } finally {
      setIsSubmitting(false);
      setUploadingImage(false);
    }
  };

  const handleDeleteProduct = async (id: string) => {
    if (window.confirm('Are you sure you want to delete this product? All related logs will be deleted.')) {
      const { error } = await supabase.from('products').delete().eq('id', id).eq('org_id', orgId);
      if (error) {
        toast.error('Error deleting product');
      } else {
        toast.success('Product deleted.');
        fetchProducts();
      }
    }
  };

  const handleOpenAdjust = (product: any) => {
    setAdjustProduct(product);
    setAdjustQuantity(0);
    setAdjustReason('Restock');
    setFormError('');
    setIsAdjustOpen(true);
  };

  const handleAdjustStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (adjustQuantity === 0) {
      setFormError('Quantity cannot be 0');
      return;
    }

    setIsSubmitting(true);
    setFormError('');

    try {
      let finalQuantity = adjustQuantity;
      if (['Sale', 'Damage', 'Loss'].includes(adjustReason) && finalQuantity > 0) {
        finalQuantity = -finalQuantity;
      }

      const { data, error } = await supabase.rpc('adjust_inventory', {
        p_product_id: adjustProduct.id,
        p_adjustment_quantity: finalQuantity,
        p_reason: adjustReason
      });

      if (error) throw error;
      
      toast.success('Stock adjusted successfully!');
      setIsAdjustOpen(false);
      fetchProducts(); // Refresh list
    } catch (err: any) {
      setFormError(err.message || 'Error adjusting stock');
      toast.error('Failed to adjust stock');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleMagicAutoFill = async () => {
    if (!name) {
      toast.error('Please enter a Product Name first!');
      return;
    }
    
    setIsGeneratingAI(true);
    const toastId = toast.loading('AI is analyzing product details...');
    
    try {
      const details = await generateProductDetails(name);
      if (details.sku) setSku(details.sku);
      if (details.description) setDescription(details.description);
      if (details.threshold) setThreshold(details.threshold);
      toast.success('Magic Auto-Fill complete!', { id: toastId });
    } catch (err: any) {
      toast.error(err.message || 'AI generation failed', { id: toastId });
    } finally {
      setIsGeneratingAI(false);
    }
  };

  const filteredProducts = products.filter(p => 
    p.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
    p.sku.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="p-6 md:p-8 max-w-[1440px] mx-auto">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4 mb-8">
        <div>
          <h1 className="text-headline-lg font-display text-primary mb-2">Products</h1>
          <p className="text-body-lg text-on-surface-variant">Manage your inventory catalog and adjust stock levels.</p>
        </div>
        {role === 'admin' && (
          <button
            onClick={() => handleOpenModal()}
            className="bg-primary hover:bg-surface-tint text-on-primary font-medium py-2 px-4 rounded-md transition-colors flex items-center gap-2 shadow-level-2"
          >
            <Plus size={20} />
            Add Product
          </button>
        )}
      </div>

      <div className="bg-white rounded-xl shadow-level-2 border border-surface-variant overflow-hidden">
        <div className="p-4 border-b border-surface-variant bg-surface-bright flex items-center">
          <div className="relative w-full max-w-md">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <Search size={18} className="text-outline" />
            </div>
            <input
              type="text"
              placeholder="Search products by name or SKU..."
              className="pl-10 pr-4 py-2 w-full rounded-full border border-outline-variant bg-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-shadow text-sm shadow-inner"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-surface-container-low text-on-surface-variant text-label-caps border-b border-surface-variant">
                <th className="px-6 py-3 font-semibold">SKU</th>
                <th className="px-6 py-3 font-semibold">Product Name</th>
                <th className="px-6 py-3 font-semibold text-right">Current Stock</th>
                <th className="px-6 py-3 font-semibold">Status</th>
                <th className="px-6 py-3 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-variant">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-on-surface-variant">Loading products...</td>
                </tr>
              ) : filteredProducts.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-on-surface-variant">No products found.</td>
                </tr>
              ) : (
                filteredProducts.map(product => {
                  const isOutOfStock = product.current_stock === 0;
                  const isLowStock = product.current_stock > 0 && product.current_stock <= product.low_stock_threshold;
                  
                  return (
                    <tr key={product.id} className="hover:bg-surface-container-lowest transition-colors">
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          {product.image_url ? (
                            <img src={product.image_url} alt={product.name} className="w-10 h-10 rounded object-cover border border-outline-variant bg-surface-container" />
                          ) : (
                            <div className="w-10 h-10 rounded flex items-center justify-center bg-surface-container border border-outline-variant text-on-surface-variant">
                              <ImageIcon size={18} />
                            </div>
                          )}
                          <span className="font-mono text-code-data text-on-surface-variant bg-surface-container px-2 py-1 rounded">{product.sku}</span>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="font-medium text-on-surface">{product.name}</div>
                        <div className="text-xs text-on-surface-variant mt-1 truncate max-w-xs">{product.description}</div>
                      </td>
                      <td className="px-6 py-4 text-right font-mono font-medium text-on-surface">
                        {product.current_stock}
                      </td>
                      <td className="px-6 py-4">
                        {isOutOfStock ? (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-error-container text-on-error-container">Out of Stock</span>
                        ) : isLowStock ? (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-tertiary-container text-on-tertiary-container">Low Stock</span>
                        ) : (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-secondary-container text-on-secondary-container bg-opacity-30">In Stock</span>
                        )}
                      </td>
                      <td className="px-6 py-4 text-right space-x-2">
                        <button 
                          onClick={() => handleOpenAdjust(product)}
                          className="p-2 text-primary hover:bg-primary-container rounded-md transition-colors"
                          title="Adjust Stock"
                        >
                          <Package size={18} />
                        </button>
                        {role === 'admin' && (
                          <>
                            <button 
                              onClick={() => handleOpenModal(product)}
                              className="p-2 text-on-surface-variant hover:text-primary hover:bg-surface-container rounded-md transition-colors"
                              title="Edit"
                            >
                              <Edit2 size={18} />
                            </button>
                            <button 
                              onClick={() => handleDeleteProduct(product.id)}
                              className="p-2 text-error hover:bg-error-container hover:text-on-error-container rounded-md transition-colors"
                              title="Delete"
                            >
                              <Trash2 size={18} />
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Adjust Stock Modal */}
      {isAdjustOpen && adjustProduct && (
        <div className="fixed inset-0 bg-on-surface bg-opacity-20 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl shadow-level-3 w-full max-w-md overflow-hidden border border-outline-variant">
            <div className="flex justify-between items-center p-4 border-b border-surface-variant">
              <h3 className="font-display text-title-md text-primary">Adjust Stock: {adjustProduct.name}</h3>
              <button onClick={() => setIsAdjustOpen(false)} className="text-on-surface-variant hover:text-error"><X size={20} /></button>
            </div>
            <form onSubmit={handleAdjustStock} className="p-6">
              {formError && <div className="mb-4 p-3 bg-error-container text-on-error-container rounded-md text-sm">{formError}</div>}
              
              <div className="mb-4 bg-surface-container p-3 rounded-lg flex justify-between items-center">
                <span className="text-body-sm font-medium text-on-surface-variant">Current Stock:</span>
                <span className="font-mono text-lg text-primary">{adjustProduct.current_stock}</span>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-body-sm font-medium text-on-surface mb-1">Adjustment Quantity</label>
                  <div className="flex items-center">
                    <button type="button" onClick={() => setAdjustQuantity(q => q - 1)} className="px-3 py-2 bg-surface-container border border-outline-variant rounded-l-md hover:bg-surface-dim">-</button>
                    <input
                      type="number"
                      required
                      value={adjustQuantity}
                      onChange={(e) => setAdjustQuantity(parseInt(e.target.value) || 0)}
                      className="w-full px-3 py-2 border-y border-outline-variant text-center focus:outline-none font-mono"
                    />
                    <button type="button" onClick={() => setAdjustQuantity(q => q + 1)} className="px-3 py-2 bg-surface-container border border-outline-variant rounded-r-md hover:bg-surface-dim">+</button>
                  </div>
                  <p className="text-xs text-on-surface-variant mt-1">Use negative values to deduct stock.</p>
                </div>

                <div>
                  <label className="block text-body-sm font-medium text-on-surface mb-1">Reason</label>
                  <select
                    value={adjustReason}
                    onChange={(e) => setAdjustReason(e.target.value)}
                    className="w-full px-3 py-2 border border-outline-variant rounded-md focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent bg-white"
                  >
                    <option value="Restock">Restock (Add)</option>
                    <option value="Sale">Sale (Deduct)</option>
                    <option value="Damage">Damage (Deduct)</option>
                    <option value="Loss">Loss (Deduct)</option>
                    <option value="Correction">Correction</option>
                  </select>
                </div>
              </div>

              <div className="mt-6 flex justify-end gap-3">
                <button type="button" onClick={() => setIsAdjustOpen(false)} className="px-4 py-2 border border-outline-variant text-on-surface-variant rounded-md hover:bg-surface-container-low transition-colors">Cancel</button>
                <button type="submit" disabled={isSubmitting || adjustProduct.current_stock + adjustQuantity < 0} className="px-4 py-2 bg-primary text-on-primary rounded-md hover:bg-surface-tint transition-colors disabled:opacity-50 flex items-center gap-2">
                  <Save size={18} />
                  {isSubmitting ? 'Saving...' : 'Confirm'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Product CRUD Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-on-surface bg-opacity-20 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl shadow-level-3 w-full max-w-md overflow-hidden border border-outline-variant">
            <div className="flex justify-between items-center p-4 border-b border-surface-variant">
              <h3 className="font-display text-title-md text-primary">{editingProduct ? 'Edit Product' : 'Add New Product'}</h3>
              <button onClick={() => setIsModalOpen(false)} className="text-on-surface-variant hover:text-error"><X size={20} /></button>
            </div>
            <form onSubmit={handleSaveProduct} className="p-6 space-y-4">
              {formError && <div className="mb-4 p-3 bg-error-container text-on-error-container rounded-md text-sm">{formError}</div>}
              
              <div>
                <div className="flex justify-between items-end mb-1">
                  <label className="block text-sm font-medium text-on-surface">Product Name</label>
                  <button 
                    type="button" 
                    onClick={handleMagicAutoFill}
                    disabled={isGeneratingAI || !name}
                    className="text-xs flex items-center gap-1 text-primary hover:text-primary-container disabled:opacity-50 transition-colors font-medium bg-primary/10 px-2 py-1 rounded-md"
                  >
                    <Sparkles size={14} />
                    {isGeneratingAI ? 'Thinking...' : 'Magic Auto-Fill'}
                  </button>
                </div>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 border border-outline-variant rounded-md focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-on-surface mb-1">SKU (Stock Keeping Unit)</label>
                <input
                  type="text"
                  required
                  value={sku}
                  onChange={(e) => setSku(e.target.value)}
                  className="w-full px-3 py-2 border border-outline-variant rounded-md focus:outline-none focus:ring-2 focus:ring-primary font-mono text-sm uppercase"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-on-surface mb-1">Low Stock Threshold</label>
                <input
                  type="number"
                  required
                  min="0"
                  value={threshold}
                  onChange={(e) => setThreshold(parseInt(e.target.value))}
                  className="w-full px-3 py-2 border border-outline-variant rounded-md focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-on-surface mb-1">Product Image (Optional)</label>
                <div className="flex items-center gap-4">
                  {imageFile || imageUrl ? (
                    <div className="relative w-16 h-16 rounded-md overflow-hidden border border-outline-variant">
                      <img 
                        src={imageFile ? URL.createObjectURL(imageFile) : imageUrl} 
                        alt="Preview" 
                        className="w-full h-full object-cover"
                      />
                      <button 
                        type="button" 
                        onClick={() => { setImageFile(null); setImageUrl(''); }}
                        className="absolute top-0 right-0 bg-error text-on-error p-0.5 rounded-bl-md"
                      >
                        <X size={12} />
                      </button>
                    </div>
                  ) : (
                    <div className="w-16 h-16 rounded-md border border-dashed border-outline-variant flex items-center justify-center bg-surface-container-lowest text-on-surface-variant">
                      <ImageIcon size={20} />
                    </div>
                  )}
                  <div className="flex-1">
                    <label className="flex items-center justify-center gap-2 px-4 py-2 border border-outline-variant rounded-md cursor-pointer hover:bg-surface-container-low transition-colors text-sm font-medium text-on-surface">
                      <Upload size={16} />
                      Choose Image
                      <input 
                        type="file" 
                        accept="image/*" 
                        className="hidden" 
                        onChange={(e) => {
                          if (e.target.files && e.target.files[0]) {
                            setImageFile(e.target.files[0]);
                          }
                        }}
                      />
                    </label>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-on-surface mb-1">Description (Optional)</label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3 py-2 border border-outline-variant rounded-md focus:outline-none focus:ring-2 focus:ring-primary min-h-[80px]"
                />
              </div>

              <div className="mt-6 flex justify-end gap-3 pt-4 border-t border-surface-variant">
                <button type="button" onClick={() => setIsModalOpen(false)} className="px-4 py-2 border border-outline-variant text-on-surface-variant rounded-md hover:bg-surface-container-low transition-colors">Cancel</button>
                <button type="submit" disabled={isSubmitting || uploadingImage} className="px-4 py-2 bg-primary text-on-primary rounded-md hover:bg-surface-tint transition-colors disabled:opacity-50 flex items-center gap-2">
                  <Save size={18} />
                  {isSubmitting || uploadingImage ? 'Saving...' : 'Save Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
