import { supabase } from '../../lib/database';
import { GradeRecipe, GradeRecipeItem } from '../../types';
import { mapRecipeFromDb, mapRecipeItemFromDb, recipeBomFieldsToDb, recipeItemBomFieldsToDb } from './mappers';

export const recipesApi = {
  // Fetch all recipes with their recipe items
  async getRecipes(): Promise<GradeRecipe[]> {
    const { data: recipesData, error: recipesError } = await supabase
      .from('grade_recipes')
      .select('*')
      .order('created_at', { ascending: false });

    if (recipesError) throw recipesError;
    if (!recipesData || recipesData.length === 0) return [];

    const recipeIds = recipesData.map((r) => r.id);
    const { data: itemsData, error: itemsError } = await supabase
      .from('grade_recipe_items')
      .select('*')
      .in('recipe_id', recipeIds);

    if (itemsError) throw itemsError;

    const itemsByRecipe = new Map<string, GradeRecipeItem[]>();
    (itemsData || []).forEach((item) => {
      const mapped = mapRecipeItemFromDb(item);
      const list = itemsByRecipe.get(item.recipe_id) || [];
      list.push(mapped);
      itemsByRecipe.set(item.recipe_id, list);
    });

    return recipesData.map((r) => mapRecipeFromDb(r, itemsByRecipe.get(r.id) || []));
  },

  // Create recipe and its child items
  async createRecipe(
    recipe: Partial<GradeRecipe>,
    items: Array<Omit<GradeRecipeItem, 'id' | 'recipeId'>>
  ): Promise<GradeRecipe> {
    const recipeId = recipe.id || 'rec-' + Date.now();
    const { data: recipeRow, error: recipeErr } = await supabase
      .from('grade_recipes')
      .insert({
        id: recipeId,
        grade_id: recipe.gradeId,
        version: recipe.version,
        base_batch_quantity: recipe.baseBatchQuantity,
        base_batch_unit_id: recipe.baseBatchUnitId,
        wastage_percent: recipe.wastagePercent || 0,
        status: recipe.status || 'Draft',
        remarks: recipe.remarks,
        variance_reason: recipe.varianceReason,
        created_by: recipe.createdBy || 'Admin',
        ...recipeBomFieldsToDb(recipe)
      })
      .select()
      .single();

    if (recipeErr) throw recipeErr;

    // Insert child items
    const itemsPayload = items.map((item, index) => ({
      id: 'item-' + Date.now() + '-' + index,
      recipe_id: recipeId,
      raw_material_id: item.rawMaterialId,
      quantity: item.quantity,
      unit_id: item.unitId,
      percentage_of_batch: item.percentageOfBatch,
      remarks: item.remarks,
      ...recipeItemBomFieldsToDb(item, recipe.formulaType)
    }));

    if (itemsPayload.length > 0) {
      const { data: insertedItems, error: itemsErr } = await supabase
        .from('grade_recipe_items')
        .insert(itemsPayload)
        .select();

      if (itemsErr) throw itemsErr;
      const mappedItems = (insertedItems || []).map(mapRecipeItemFromDb);
      return mapRecipeFromDb(recipeRow, mappedItems);
    }

    return mapRecipeFromDb(recipeRow, []);
  },

  // Update recipe status
  async updateRecipeStatus(recipeId: string, status: 'Draft' | 'Active' | 'Inactive'): Promise<void> {
    const { error } = await supabase
      .from('grade_recipes')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('id', recipeId);

    if (error) throw error;
  },

  // Formulation (BOM) approval workflow: moves formula_status and the legacy status together
  async setFormulaStatus(
    recipeId: string,
    patch: { formulaStatus: 'DRAFT' | 'TRIAL' | 'APPROVED' | 'OBSOLETE'; status: 'Draft' | 'Active' | 'Inactive'; approvedBy?: string; approvedAt?: string }
  ): Promise<void> {
    const { error } = await supabase
      .from('grade_recipes')
      .update({
        formula_status: patch.formulaStatus,
        status: patch.status,
        ...(patch.approvedBy ? { approved_by: patch.approvedBy, approved_at: patch.approvedAt } : {}),
        updated_at: new Date().toISOString()
      })
      .eq('id', recipeId);
    if (error) throw error;
  },

  // Edit existing recipe
  async editRecipe(
    recipeId: string,
    data: Partial<GradeRecipe>,
    items: Array<Omit<GradeRecipeItem, 'id' | 'recipeId'>>
  ): Promise<GradeRecipe> {
    const { data: updatedRecipe, error: updateErr } = await supabase
      .from('grade_recipes')
      .update({
        base_batch_quantity: data.baseBatchQuantity,
        base_batch_unit_id: data.baseBatchUnitId,
        wastage_percent: data.wastagePercent || 0,
        status: data.status,
        remarks: data.remarks,
        variance_reason: data.varianceReason,
        ...recipeBomFieldsToDb(data),
        updated_at: new Date().toISOString()
      })
      .eq('id', recipeId)
      .select()
      .single();

    if (updateErr) throw updateErr;

    // Delete existing items and recreate
    await supabase.from('grade_recipe_items').delete().eq('recipe_id', recipeId);

    const itemsPayload = items.map((item, idx) => ({
      id: 'item-' + Date.now() + '-' + idx,
      recipe_id: recipeId,
      raw_material_id: item.rawMaterialId,
      quantity: item.quantity,
      unit_id: item.unitId,
      percentage_of_batch: item.percentageOfBatch,
      remarks: item.remarks,
      ...recipeItemBomFieldsToDb(item, data.formulaType)
    }));

    let mappedItems: GradeRecipeItem[] = [];
    if (itemsPayload.length > 0) {
      const { data: insertedItems, error: insertErr } = await supabase
        .from('grade_recipe_items')
        .insert(itemsPayload)
        .select();
      if (insertErr) throw insertErr;
      mappedItems = (insertedItems || []).map(mapRecipeItemFromDb);
    }

    return mapRecipeFromDb(updatedRecipe, mappedItems);
  }
};
