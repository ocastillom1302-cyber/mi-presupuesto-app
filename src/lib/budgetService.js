import { supabase, getSupabaseConfig } from './supabaseClient';
import { getLocalData, saveLocalData } from './localDb';

// Helper for local mode storage
const getLocalDemoBudgets = () => {
  return getLocalData('presu_demo_budgets', []);
};

const getLocalDemoBudgetRows = () => getLocalData('presu_demo_budget_rows', []);
const saveLocalDemoBudgetRows = (rows) => saveLocalData('presu_demo_budget_rows', rows);

const getLocalDemoProgressReports = () => getLocalData('presu_demo_progress_reports', []);
const saveLocalDemoProgressReports = (reports) => saveLocalData('presu_demo_progress_reports', reports);

const generateBudgetNumber = () => {
  const year = new Date().getFullYear();
  const randomNum = Math.floor(Math.random() * 1000).toString().padStart(3, '0');
  return `PRE-${year}-${randomNum}`;
};

const wait = (ms) => new Promise(resolve => setTimeout(resolve, ms));

// ==========================================
// BUDGET CRUD
// ==========================================

export const fetchBudgets = async () => {
  const { isDemoMode } = getSupabaseConfig();
  if (isDemoMode) {
    await wait(300);
    return getLocalDemoBudgets();
  }

  const { data, error } = await supabase
    .from('budgets')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) throw error;
  return data || [];
};

export const createBudget = async (userId, budgetData) => {
  const { isDemoMode } = getSupabaseConfig();
  const newEntry = {
    user_id: userId,
    budget_number: generateBudgetNumber(),
    title: budgetData.title,
    client: budgetData.client || 'Cliente General',
    amount: parseFloat(budgetData.amount) || 0,
    status: 'Borrador',
    general_expenses_percentage: 10.00,
    utility_percentage: 10.00,
    tax_percentage: 19.00
  };

  if (isDemoMode) {
    newEntry.id = Date.now().toString(36) + Math.random().toString(36).substring(2);
    newEntry.created_at = new Date().toISOString();
  }

  if (isDemoMode) {
    await wait(300);
    const current = getLocalDemoBudgets();
    const updated = [newEntry, ...current];
    saveLocalData('presu_demo_budgets', updated);
    return newEntry;
  }

  const { data, error } = await supabase
    .from('budgets')
    .insert([newEntry])
    .select()
    .single();

  if (error) throw error;
  return data;
};

export const deleteBudget = async (id) => {
  const { isDemoMode } = getSupabaseConfig();
  if (isDemoMode) {
    await wait(300);
    const current = getLocalDemoBudgets();
    const updated = current.filter(b => b.id !== id);
    saveLocalData('presu_demo_budgets', updated);
    // Also delete rows
    const rows = getLocalDemoBudgetRows();
    saveLocalDemoBudgetRows(rows.filter(r => r.budget_id !== id));
    return true;
  }

  const { error } = await supabase.from('budgets').delete().eq('id', id);
  if (error) throw error;
  return true;
};

export const updateBudgetSettings = async (budgetId, updates) => {
  const { isDemoMode } = getSupabaseConfig();
  if (isDemoMode) {
    await wait(300);
    const budgets = getLocalDemoBudgets();
    const index = budgets.findIndex(b => b.id === budgetId);
    if (index !== -1) {
      budgets[index] = { ...budgets[index], ...updates };
      saveLocalData('presu_demo_budgets', budgets);
    }
    return;
  }

  const { error } = await supabase
    .from('budgets')
    .update(updates)
    .eq('id', budgetId);
    
  if (error) throw error;
};

// ==========================================
// BUDGET ROWS CRUD
// ==========================================

export const getBudgetRows = async (budgetId) => {
  const { isDemoMode } = getSupabaseConfig();
  if (isDemoMode) {
    await wait(300);
    return getLocalDemoBudgetRows().filter(r => r.budget_id === budgetId).sort((a, b) => a.order_index - b.order_index);
  }

  const { data, error } = await supabase
    .from('budget_rows')
    .select('*')
    .eq('budget_id', budgetId)
    .order('order_index', { ascending: true });

  if (error) throw error;
  return data || [];
};

const recalculateBudgetTotalLocal = (budgetId) => {
  const rows = getLocalDemoBudgetRows().filter(r => r.budget_id === budgetId);
  const total = rows.reduce((acc, curr) => acc + (curr.total_price || 0), 0);
  
  const budgets = getLocalDemoBudgets();
  const index = budgets.findIndex(b => b.id === budgetId);
  if (index !== -1) {
    budgets[index].amount = total;
    saveLocalData('presu_demo_budgets', budgets);
  }
};

const recalculateBudgetTotalSupabase = async (budgetId) => {
  const { data, error } = await supabase
    .from('budget_rows')
    .select('total_price')
    .eq('budget_id', budgetId);
    
  if (error) throw error;
  const total = data.reduce((acc, curr) => acc + (curr.total_price || 0), 0);
  
  const { error: updateError } = await supabase
    .from('budgets')
    .update({ amount: total })
    .eq('id', budgetId);
    
  if (updateError) throw updateError;
};

export const recalculateNumeration = async (budgetId) => {
  const { isDemoMode } = getSupabaseConfig();
  let rows = [];
  
  if (isDemoMode) {
    rows = getLocalDemoBudgetRows()
      .filter(r => r.budget_id === budgetId)
      .sort((a, b) => a.order_index - b.order_index);
  } else {
    const { data } = await supabase
      .from('budget_rows')
      .select('*')
      .eq('budget_id', budgetId)
      .order('order_index', { ascending: true });
    rows = data || [];
  }

  const counters = [];
  const updates = [];

  rows.forEach((row) => {
    if (row.row_type === 'title') {
      const lvl = row.level || 0;
      counters.length = lvl + 1; // Truncate deeper levels
      counters[lvl] = (counters[lvl] || 0) + 1;
      
      const newCode = counters.join('.');
      if (row.code !== newCode) {
        updates.push({ id: row.id, code: newCode });
      }
    } else {
      const lvl = counters.length; // Items are one level deeper than current active title
      counters[lvl] = (counters[lvl] || 0) + 1;
      const newCode = counters.join('.');
      
      if (row.code !== newCode) {
        updates.push({ id: row.id, code: newCode });
      }
    }
  });

  if (updates.length > 0) {
    if (isDemoMode) {
      const allRows = getLocalDemoBudgetRows();
      updates.forEach(u => {
        const idx = allRows.findIndex(r => r.id === u.id);
        if (idx !== -1) allRows[idx].code = u.code;
      });
      saveLocalDemoBudgetRows(allRows);
    } else {
      await Promise.all(updates.map(u => 
        supabase.from('budget_rows').update({ code: u.code }).eq('id', u.id)
      ));
    }
  }
};

export const createBudgetRow = async (row) => {
  const { isDemoMode } = getSupabaseConfig();
  
  const newRow = {
    ...row,
    total_price: (row.quantity || 0) * (row.unit_price || 0)
  };

  if (isDemoMode) {
    await wait(300);
    newRow.id = Date.now().toString(36) + Math.random().toString(36).substring(2);
    newRow.created_at = new Date().toISOString();
    const rows = getLocalDemoBudgetRows();
    saveLocalDemoBudgetRows([...rows, newRow]);
    recalculateBudgetTotalLocal(row.budget_id);
    await recalculateNumeration(row.budget_id);
    return newRow;
  }

  const insertPayload = { ...newRow };
  delete insertPayload.total_price;

  const { data, error } = await supabase
    .from('budget_rows')
    .insert([insertPayload])
    .select()
    .single();

  if (error) throw error;
  await recalculateBudgetTotalSupabase(row.budget_id);
  await recalculateNumeration(row.budget_id);
  data.total_price = (data.quantity || 0) * (data.unit_price || 0);
  return data;
};


export const createBudgetRowsBatch = async (rowsArray, budgetId) => {
  const { isDemoMode } = getSupabaseConfig();
  
  const mappedRows = rowsArray.map((row) => {
    return {
      ...row,
      budget_id: budgetId,
      total_price: (row.quantity || 0) * (row.unit_price || 0)
    };
  });

  if (isDemoMode) {
    await wait(300);
    const newRows = mappedRows.map(r => ({
      ...r,
      id: Date.now().toString(36) + Math.random().toString(36).substring(2),
      created_at: new Date().toISOString()
    }));
    const currentRows = getLocalDemoBudgetRows();
    saveLocalDemoBudgetRows([...currentRows, ...newRows]);
    recalculateBudgetTotalLocal(budgetId);
    await recalculateNumeration(budgetId);
    return newRows;
  }

  const insertPayloads = mappedRows.map(r => {
    const payload = { ...r };
    delete payload.total_price;
    return payload;
  });

  const { data, error } = await supabase
    .from('budget_rows')
    .insert(insertPayloads)
    .select();

  if (error) throw error;
  await recalculateBudgetTotalSupabase(budgetId);
  await recalculateNumeration(budgetId);
  return data;
};

export const updateBudgetRow = async (id, updates, budgetId) => {
  const { isDemoMode } = getSupabaseConfig();
  
  const calculatedUpdates = {
    ...updates
  };
  if (updates.quantity !== undefined || updates.unit_price !== undefined) {
    // If either changed, the caller should probably send both, but let's assume total_price is recalculated on server or client.
    // We trust the client to send the right total_price, but let's enforce it if we have both
    if (updates.quantity !== undefined && updates.unit_price !== undefined) {
       calculatedUpdates.total_price = updates.quantity * updates.unit_price;
    }
  }

  if (isDemoMode) {
    await wait(300);
    const rows = getLocalDemoBudgetRows();
    const index = rows.findIndex(r => r.id === id);
    if (index !== -1) {
      rows[index] = { ...rows[index], ...calculatedUpdates };
      saveLocalDemoBudgetRows(rows);
      recalculateBudgetTotalLocal(budgetId);
      return rows[index];
    }
    throw new Error("Row not found");
  }

  const updatePayload = { ...calculatedUpdates };
  delete updatePayload.total_price;

  const { data, error } = await supabase
    .from('budget_rows')
    .update(updatePayload)
    .eq('id', id)
    .select()
    .single();

  if (error) throw error;
  await recalculateBudgetTotalSupabase(budgetId);
  data.total_price = (data.quantity || 0) * (data.unit_price || 0);
  return data;
};

export const deleteBudgetRow = async (id, budgetId) => {
  const { isDemoMode } = getSupabaseConfig();
  if (isDemoMode) {
    await wait(300);
    const rows = getLocalDemoBudgetRows();
    saveLocalDemoBudgetRows(rows.filter(r => r.id !== id));
    recalculateBudgetTotalLocal(budgetId);
    await recalculateNumeration(budgetId);
    return true;
  }

  const { error } = await supabase.from('budget_rows').delete().eq('id', id);
  if (error) throw error;
  await recalculateBudgetTotalSupabase(budgetId);
  await recalculateNumeration(budgetId);
  return true;
};

// ==========================================
// DUPLICATE BUDGET
// ==========================================

export const duplicateBudget = async (budgetId) => {
  const { isDemoMode } = getSupabaseConfig();
  
  if (isDemoMode) {
    await wait(300);
    const budgets = getLocalDemoBudgets();
    const originalBudget = budgets.find(b => b.id === budgetId);
    if (!originalBudget) throw new Error("Presupuesto original no encontrado");

    // Clone budget
    const newBudget = {
      ...originalBudget,
      id: Date.now().toString(36) + Math.random().toString(36).substring(2),
      title: `${originalBudget.title} (Copia)`,
      budget_number: generateBudgetNumber(),
      created_at: new Date().toISOString(),
      status: 'Borrador'
    };

    const updatedBudgets = [newBudget, ...budgets];
    saveLocalData('presu_demo_budgets', updatedBudgets);

    // Clone rows
    const rows = getLocalDemoBudgetRows();
    const originalRows = rows.filter(r => r.budget_id === budgetId);
    
    const clonedRows = originalRows.map(r => ({
      ...r,
      id: Date.now().toString(36) + Math.random().toString(36).substring(2),
      budget_id: newBudget.id,
      created_at: new Date().toISOString()
    }));

    if (clonedRows.length > 0) {
      saveLocalDemoBudgetRows([...rows, ...clonedRows]);
    }

    return newBudget;
  }

  // SUPABASE MODE
  const { data: originalBudget, error: fetchErr } = await supabase
    .from('budgets')
    .select('*')
    .eq('id', budgetId)
    .single();

  if (fetchErr) throw fetchErr;

  const newBudgetEntry = {
    user_id: originalBudget.user_id,
    budget_number: generateBudgetNumber(),
    title: `${originalBudget.title} (Copia)`,
    client: originalBudget.client,
    amount: originalBudget.amount,
    status: 'Borrador',
    general_expenses_percentage: originalBudget.general_expenses_percentage,
    utility_percentage: originalBudget.utility_percentage,
    tax_percentage: originalBudget.tax_percentage
  };

  const { data: newBudget, error: insertErr } = await supabase
    .from('budgets')
    .insert([newBudgetEntry])
    .select()
    .single();

  if (insertErr) throw insertErr;

  // CLONE ROWS
  const { data: originalRows, error: rowsFetchErr } = await supabase
    .from('budget_rows')
    .select('*')
    .eq('budget_id', budgetId);

  if (rowsFetchErr) throw rowsFetchErr;

  if (originalRows && originalRows.length > 0) {
    const newRows = originalRows.map(row => {
      const { id, created_at, ...rest } = row;
      return {
        ...rest,
        budget_id: newBudget.id
      };
    });

    const { error: rowsInsertErr } = await supabase
      .from('budget_rows')
      .insert(newRows);
      
    if (rowsInsertErr) throw rowsInsertErr;
  }

  return newBudget;
};

// ==========================================
// PROGRESS / EDP CRUD
// ==========================================

export const updateBudgetRowProgress = async (rowId, progressQty) => {
  const { isDemoMode } = getSupabaseConfig();
  
  if (isDemoMode) {
    await wait(200);
    const rows = getLocalDemoBudgetRows();
    const index = rows.findIndex(r => r.id === rowId);
    if (index !== -1) {
      rows[index].progress_qty = parseFloat(progressQty) || 0;
      saveLocalDemoBudgetRows(rows);
    }
    return true;
  }

  const { error } = await supabase
    .from('budget_rows')
    .update({ progress_qty: parseFloat(progressQty) || 0 })
    .eq('id', rowId);

  if (error) throw error;
  return true;
};

export const getProgressReports = async (budgetId) => {
  const { isDemoMode } = getSupabaseConfig();
  
  if (isDemoMode) {
    await wait(300);
    const reports = getLocalDemoProgressReports();
    return reports.filter(r => r.budget_id === budgetId).sort((a, b) => b.edp_number - a.edp_number);
  }

  const { data, error } = await supabase
    .from('progress_reports')
    .select('*')
    .eq('budget_id', budgetId)
    .order('edp_number', { ascending: false });

  if (error) throw error;
  return data || [];
};

export const closeProgressPeriod = async (budgetId, currentRows, title = null) => {
  const { isDemoMode } = getSupabaseConfig();
  const totalAmount = currentRows.reduce((acc, row) => acc + ((parseFloat(row.progress_qty) || 0) * (parseFloat(row.unit_price) || 0)), 0);
  
  if (isDemoMode) {
    await wait(400);
    // Update rows
    const rows = getLocalDemoBudgetRows();
    const updated = rows.map(r => {
      if (r.budget_id === budgetId) {
        return {
          ...r,
          prev_progress_qty: (parseFloat(r.prev_progress_qty) || 0) + (parseFloat(r.progress_qty) || 0),
          progress_qty: 0
        };
      }
      return r;
    });
    saveLocalDemoBudgetRows(updated);

    // Save report
    const reports = getLocalDemoProgressReports();
    const budgetReports = reports.filter(r => r.budget_id === budgetId);
    const nextEdpNumber = budgetReports.length > 0 ? Math.max(...budgetReports.map(r => r.edp_number)) + 1 : 1;
    
    // Create details
    const details = currentRows
      .filter(r => (parseFloat(r.progress_qty) || 0) > 0)
      .map(r => ({ id: r.id, qty: parseFloat(r.progress_qty) }));

    reports.push({
      id: crypto.randomUUID(),
      budget_id: budgetId,
      edp_number: nextEdpNumber,
      total_amount: totalAmount,
      created_at: new Date().toISOString(),
      details,
      title
    });
    saveLocalDemoProgressReports(reports);

    return true;
  }

  // Supabase
  // 1. Get next EDP number
  const { data: existingReports } = await supabase
    .from('progress_reports')
    .select('edp_number')
    .eq('budget_id', budgetId);
    
  const nextEdpNumber = existingReports && existingReports.length > 0 
    ? Math.max(...existingReports.map(r => r.edp_number)) + 1 
    : 1;

  // 2. Insert report
  const details = currentRows
    .filter(r => (parseFloat(r.progress_qty) || 0) > 0)
    .map(r => ({ id: r.id, qty: parseFloat(r.progress_qty) }));

  const { error: insertError } = await supabase
    .from('progress_reports')
    .insert([{
      budget_id: budgetId,
      edp_number: nextEdpNumber,
      total_amount: totalAmount,
      details: details,
      title: title
    }]);
  
  if (insertError) throw insertError;

  // 3. update rows that had progress > 0
  const rowsToUpdate = currentRows.filter(r => (parseFloat(r.progress_qty) || 0) > 0);
  
  if (rowsToUpdate.length === 0) return true;

  const promises = rowsToUpdate.map(row => {
    const newPrev = (parseFloat(row.prev_progress_qty) || 0) + (parseFloat(row.progress_qty) || 0);
    return supabase
      .from('budget_rows')
      .update({ prev_progress_qty: newPrev, progress_qty: 0 })
      .eq('id', row.id);
  });

  await Promise.all(promises);
  return true;
};

export const deleteProgressReport = async (reportId, budgetId) => {
  const { isDemoMode } = getSupabaseConfig();

  if (isDemoMode) {
    await wait(300);
    const reports = getLocalDemoProgressReports();
    const reportToDelete = reports.find(r => r.id === reportId);
    
    if (reportToDelete && reportToDelete.details) {
      const rows = getLocalDemoBudgetRows();
      const updatedRows = rows.map(r => {
        if (r.budget_id === budgetId) {
          const detail = reportToDelete.details.find(d => d.id === r.id);
          if (detail) {
            return { ...r, prev_progress_qty: Math.max(0, (parseFloat(r.prev_progress_qty) || 0) - detail.qty) };
          }
        }
        return r;
      });
      saveLocalDemoBudgetRows(updatedRows);
    }
    saveLocalDemoProgressReports(reports.filter(r => r.id !== reportId));
    return true;
  }

  // Supabase
  // 1. Get the report details
  const { data: report, error: reportError } = await supabase
    .from('progress_reports')
    .select('details')
    .eq('id', reportId)
    .single();

  if (reportError) throw reportError;

  // 2. If it has details, revert the rows
  if (report && report.details && Array.isArray(report.details)) {
    // We need the current prev_progress_qty for each affected row to subtract correctly
    // or just use an RPC if we had one. Since we don't, we fetch current rows first.
    const { data: currentRows, error: fetchError } = await supabase
      .from('budget_rows')
      .select('id, prev_progress_qty')
      .eq('budget_id', budgetId);

    if (fetchError) throw fetchError;

    const promises = report.details.map(detail => {
      const row = currentRows.find(r => r.id === detail.id);
      if (row) {
        const newPrev = Math.max(0, (parseFloat(row.prev_progress_qty) || 0) - detail.qty);
        return supabase
          .from('budget_rows')
          .update({ prev_progress_qty: newPrev })
          .eq('id', detail.id);
      }
      return null;
    }).filter(p => p !== null);

    if (promises.length > 0) {
      await Promise.all(promises);
    }
  }

  // 3. Delete the report
  const { error: deleteError } = await supabase
    .from('progress_reports')
    .delete()
    .eq('id', reportId);

  if (deleteError) throw deleteError;

  return true;
};
