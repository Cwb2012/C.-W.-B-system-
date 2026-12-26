/* =========================================================
   C.W.B SYSTEM — MIXING PAINT MANAGEMENT
   Frontend for the existing Supabase Mixing Paint tables/RPCs.
   Does not deduct stock until cwb_mixing_send_preparation succeeds.
   ========================================================= */
(function () {
  'use strict';

  const TABLES = {
    products: 'products',
    preparations: 'cwb_mixing_preparations',
    batches: 'cwb_mixing_stock_batches',
    movements: 'cwb_mixing_stock_movements'
  };
  const CONFIRM_RPC = 'cwb_mixing_confirm_preparation';
  const SEND_RPC = 'cwb_mixing_send_preparation';
  const MIXER_ROLE_ID = 24;
  const CEO_ROLE_ID = 1;

  let initialized = false;
  let busy = false;
  let currentUser = null;
  let currentRoleId = null;
  let sourceProducts = [];
  let editingPreparationId = null;

  const $ = (id) => document.getElementById(id);
  const db = () => window.cwbSupabaseClient || window.supabaseClient || window.supabase || null;

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, (ch) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[ch]));
  }

  function number(value) {
    const n = Number(value);
    return Number.isFinite(n) ? n : 0;
  }

  function qty(value) {
    return number(value).toLocaleString('en-US', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 3
    });
  }

  function dateTime(value) {
    if (!value) return '—';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString();
  }

  function notice(message, isError) {
    const box = $('mpMessage');
    if (!box) { alert(message); return; }
    box.textContent = message;
    box.style.display = 'block';
    box.style.background = isError ? '#fef2f2' : '#ecfdf5';
    box.style.color = isError ? '#991b1b' : '#065f46';
  }

  function setBusy(value) {
    busy = Boolean(value);
    document.querySelectorAll('#mixingpaint button').forEach((button) => {
      button.disabled = busy;
    });
  }

  function makePreparationCode() {
    const suffix = (window.crypto && typeof window.crypto.randomUUID === 'function')
      ? window.crypto.randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase()
      : Math.random().toString(36).slice(2, 10).toUpperCase();
    return 'MP-' + Date.now() + '-' + suffix;
  }

  function mount() {
    if ($('mixingpaint')) return;

    const section = document.createElement('section');
    section.id = 'mixingpaint';
    section.className = 'card hidden';
    section.innerHTML = `
      <style>
        #mixingpaint{color:#111827}
        #mixingpaint .mp-banner{background:linear-gradient(120deg,#991b1b,#f97316,#1d4ed8);color:#fff;padding:15px;border-radius:10px;text-align:center}
        #mixingpaint .mp-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px}
        #mixingpaint label{display:block;font-size:13px;font-weight:700;margin:8px 0 4px}
        #mixingpaint input,#mixingpaint select,#mixingpaint textarea{width:100%;box-sizing:border-box;padding:10px;border:1px solid #cbd5e1;border-radius:7px;background:#fff;color:#111827}
        #mixingpaint textarea{min-height:65px}
        #mixingpaint .mp-panel{border:1px solid #e5e7eb;border-radius:10px;padding:12px;margin-top:14px;background:#fff}
        #mixingpaint .mp-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}
        #mixingpaint .mp-btn{border:0;border-radius:7px;padding:10px 13px;background:#b91c1c;color:#fff;font-weight:700;cursor:pointer}
        #mixingpaint .mp-btn.secondary{background:#1f2937}
        #mixingpaint .mp-btn:disabled{opacity:.55;cursor:wait}
        #mixingpaint .mp-table-wrap{overflow:auto;margin-top:9px}
        #mixingpaint table{border-collapse:collapse;width:100%;min-width:650px}
        #mixingpaint th,#mixingpaint td{border:1px solid #e5e7eb;padding:8px;text-align:left;font-size:12px;vertical-align:top}
        #mixingpaint th{background:#111827;color:#fff}
        #mixingpaint .mp-muted{font-size:12px;color:#6b7280}
        #mixingpaint .mp-chip{display:inline-block;padding:3px 7px;border-radius:20px;background:#f3f4f6;font-size:11px}
        #mixingpaint .mp-error{color:#991b1b}
        @media(max-width:600px){#mixingpaint .mp-grid{grid-template-columns:1fr}}
      </style>

      <div class="mp-banner">
        <h2 style="margin:0;color:#fff">C.W.B System</h2>
        <h3 style="margin:5px 0;color:#fff">MIXING PAINT MANAGEMENT</h3>
        <strong>Better Quality is our priority</strong>
      </div>

      <div id="mpMessage" style="display:none;padding:10px;border-radius:7px;margin-top:12px"></div>
      <p class="mp-muted">La préparation est enregistrée en Draft. Send to Sales réserve les quantités sources sans déduire le stock Inventory. La déduction intervient uniquement après confirmation de réception par Sales ou le CEO.</p>

            <div class="mp-panel">
        <h3 style="margin-top:0">Search Existing Paint</h3>
        <p class="mp-muted">Vérifiez le stock existant avant de créer une nouvelle préparation.</p>
        <div class="mp-actions" style="margin-top:6px">
          <input id="mpPaintSearchCode" maxlength="80" placeholder="Code couleur, ex. 3R0" style="flex:1;min-width:150px">
          <button class="mp-btn secondary" type="button" id="mpPaintSearchButton">Search</button>
        </div>
        <div id="mpPaintSearchResults" class="mp-muted" style="margin-top:10px"></div>
      </div>

      <div id="mpPreparationPanel" class="mp-panel">
        <h3 id="mpFormTitle">Nouvelle préparation</h3>
        <div class="mp-grid">
          <div><label for="mpColorCode">Code couleur *</label><input id="mpColorCode" maxlength="80" placeholder="Ex. Toyota 1F7"></div>
          <div><label for="mpSourceProduct">Produit source Inventory *</label><select id="mpSourceProduct"><option value="">Chargement des produits...</option></select></div>
          <div><label for="mpPreparedQuantity">Quantité finale préparée (L) *</label><input id="mpPreparedQuantity" type="number" min="0.001" step="0.001" placeholder="Ex. 2"></div>
          <div><label>Déduction Inventory estimée</label><input id="mpSourcePreview" readonly placeholder="Sélectionnez un produit et une quantité"></div>
        </div>
        <div id="mpSourceDetails" class="mp-muted" style="margin-top:7px"></div>
        <label for="mpNotes">Notes</label><textarea id="mpNotes" maxlength="2000" placeholder="Notes facultatives sur la préparation"></textarea>
        <div class="mp-actions">
          <button class="mp-btn secondary" type="button" id="mpClear">New / Clear</button>
          <button class="mp-btn secondary" type="button" id="mpSaveDraft">Save Draft</button>
          <button class="mp-btn" type="button" id="mpSaveSend">Send to Sales</button>
        </div>
        <p class="mp-muted">Le champ quantité correspond à la quantité finale prête à vendre. Aucun suivi gramme par gramme des ingrédients n'est demandé.</p>
      </div>

      <div class="mp-panel">
        <div class="mp-actions" style="justify-content:space-between;align-items:center;margin-top:0">
          <h3 style="margin:0">Préparations et historique</h3>
          <button class="mp-btn secondary" type="button" id="mpRefresh">Refresh</button>
        </div>
        <div class="mp-table-wrap"><table>
          <thead><tr><th>Préparation</th><th>Code couleur</th><th>Version</th><th>Quantité finale</th><th>Produit source</th><th>Statut</th><th>Date</th><th>Action</th></tr></thead>
          <tbody id="mpPreparationRows"><tr><td colspan="8">Chargement...</td></tr></tbody>
        </table></div>
      </div>

      <div class="mp-panel">
        <h3>Stock Mixing Paint disponible</h3>
        <div class="mp-table-wrap"><table>
          <thead><tr><th>Code couleur</th><th>Préparation</th><th>Version</th><th>Stock initial</th><th>Stock restant</th><th>Unité</th><th>Date</th></tr></thead>
          <tbody id="mpBatchRows"><tr><td colspan="7">Chargement...</td></tr></tbody>
        </table></div>
        <div id="mpColorTotals" class="mp-muted" style="margin-top:9px"></div>
      </div>

      <div class="mp-panel">
        <h3>Mouvements de stock</h3>
        <div class="mp-table-wrap"><table>
          <thead><tr><th>Date</th><th>Type</th><th>Code couleur</th><th>Quantité</th><th>Référence</th><th>Notes</th></tr></thead>
          <tbody id="mpMovementRows"><tr><td colspan="6">Chargement...</td></tr></tbody>
        </table></div>
      </div>
    `;

    const parent = document.querySelector('.container') || document.body;
    parent.appendChild(section);

    $('mpClear').addEventListener('click', clearForm);
    $('mpSaveDraft').addEventListener('click', () => savePreparation(false));
    $('mpSaveSend').addEventListener('click', () => savePreparation(true));
    $('mpRefresh').addEventListener('click', loadAll);
         $('mpPaintSearchButton').addEventListener('click', () =>
      searchExistingPaint($('mpPaintSearchCode').value, 'mpPaintSearchResults')
    );
    $('mpPaintSearchCode').addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        searchExistingPaint($('mpPaintSearchCode').value, 'mpPaintSearchResults');
      }
    });
    $('mpSourceProduct').addEventListener('change', updateSourcePreview);
    $('mpPreparedQuantity').addEventListener('input', updateSourcePreview);
    $('mpPreparationRows').addEventListener('click', handlePreparationAction);
  }

  async function loadIdentity() {
    const client = db();
    if (!client) throw new Error('Connexion Supabase introuvable.');
    const { data, error } = await client.auth.getUser();
    if (error) throw error;
    currentUser = data && data.user ? data.user : null;
    if (!currentUser) throw new Error('Veuillez vous connecter à C.W.B.');
        const { data: profile, error: profileError } = await client
      .from('cwb_profiles')
      .select('id,active,role_id')
      .eq('id', currentUser.id)
      .maybeSingle();
    if (profileError) throw profileError;
    if (!profile || profile.active === false) throw new Error('Profil C.W.B inactif ou introuvable.');
    currentRoleId = Number(profile.role_id);
  }

  function isMixer() { return currentRoleId === MIXER_ROLE_ID; }
  function isCEO() { return currentRoleId === CEO_ROLE_ID; }
  function canConfirmReceipt() {
  return [1, 2].includes(currentRoleId);
}

    async function loadProducts() {
    const client = db();
    const { data, error } = await client
      .from(TABLES.products)
      .select('id,name,quantity,unit,capacity_litre,Supplier,supplier_reference,cwb_product_code,cwb_color_group,brand,is_mixing_base')
      .eq('is_mixing_base', true)
      .order('name', { ascending: true });

    if (error) throw error;

    sourceProducts = (data || []).filter((product) => {
      if (!String(product.cwb_product_code || '').trim()) return false;
      if (product.unit === 'Litre') return true;
      if (product.unit === 'Gallon') return number(product.capacity_litre) > 0;
      return false;
    });

    const select = $('mpSourceProduct');
    if (!select) return;
    select.innerHTML = '<option value="">-- Sélectionner un produit source --</option>' +
      sourceProducts.map((product) => {
        const label = product.name + ' — ' + qty(product.quantity) + ' ' + product.unit +
          (product.Supplier ? ' — ' + product.Supplier : '') +
          (product.supplier_reference ? ' / ' + product.supplier_reference : '');
        return '<option value="' + esc(product.id) + '">' + esc(label) + '</option>';
      }).join('');
    updateSourcePreview();
  }

  function selectedProduct() {
    const id = $('mpSourceProduct') ? $('mpSourceProduct').value : '';
    return sourceProducts.find((product) => String(product.id) === String(id)) || null;
  }

  function calculateSourceDeduction(product, preparedLitres) {
    if (!product || preparedLitres <= 0) return 0;
    if (product.unit === 'Litre') return preparedLitres;
    if (product.unit === 'Gallon' && number(product.capacity_litre) > 0) {
      return preparedLitres / number(product.capacity_litre);
    }
    throw new Error('Le produit source doit être en Litre ou Gallon avec une capacité en litres valide.');
  }

  function updateSourcePreview() {
    const product = selectedProduct();
    const prepared = number($('mpPreparedQuantity') && $('mpPreparedQuantity').value);
    const preview = $('mpSourcePreview');
    const details = $('mpSourceDetails');
    if (!preview) return;
    if (!product) {
      preview.value = '';
      if (details) details.textContent = 'Seuls les produits Inventory en Litre ou Gallon (avec capacité définie) peuvent être utilisés.';
      return;
    }
    const deduction = calculateSourceDeduction(product, prepared);
    preview.value = prepared > 0 ? qty(deduction) + ' ' + product.unit : 'Saisir la quantité finale';
    if (details) {
      details.textContent = 'Stock actuel : ' + qty(product.quantity) + ' ' + product.unit +
        (product.unit === 'Gallon' ? ' (' + qty(product.capacity_litre) + ' L/Gallon)' : '') +
        (product.cwb_product_code ? ' | Code C.W.B : ' + product.cwb_product_code : '') +
        (product.cwb_color_group ? ' | Groupe : ' + product.cwb_color_group : '');
    }
  }

  async function nextVersion(colorCode) {
    const client = db();
    const { data, error } = await client
      .from(TABLES.preparations)
      .select('version')
      .ilike('color_code', colorCode)
      .order('version', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw error;
    return data ? number(data.version) + 1 : 1;
  }

  function clearForm() {
    editingPreparationId = null;
    if ($('mpColorCode')) $('mpColorCode').value = '';
    if ($('mpSourceProduct')) $('mpSourceProduct').value = '';
    if ($('mpPreparedQuantity')) $('mpPreparedQuantity').value = '';
    if ($('mpNotes')) $('mpNotes').value = '';
    if ($('mpFormTitle')) $('mpFormTitle').textContent = 'Nouvelle préparation';
    if ($('mpSaveDraft')) $('mpSaveDraft').textContent = 'Save Draft';
    updateSourcePreview();
  }

  async function savePreparation(andSend) {
    if (busy) return;
    if (!isMixer() && !isCEO()) {
  notice('Seuls le CEO et le Mixer peuvent créer ou modifier une préparation.', true);
  return;
}

    const colorCode = String($('mpColorCode').value || '').trim();
    const product = selectedProduct();
    const preparedQuantity = number($('mpPreparedQuantity').value);
    const notes = String($('mpNotes').value || '').trim();

    if (!colorCode) { notice('Saisissez le code couleur.', true); return; }
    if (!product) { notice('Sélectionnez un produit source Inventory.', true); return; }
    if (!(preparedQuantity > 0)) { notice('La quantité finale doit être supérieure à zéro.', true); return; }

    let sourceDeduction;
    try { sourceDeduction = calculateSourceDeduction(product, preparedQuantity); }
    catch (error) { notice(error.message, true); return; }
    if (!(sourceDeduction > 0)) { notice('La quantité de déduction calculée est invalide.', true); return; }

    setBusy(true);
    try {
      const client = db();
      const payload = {
        color_code: colorCode,
        source_product_id: product.id,
        source_quantity_deducted: sourceDeduction,
        source_unit: product.unit,
        prepared_quantity: Math.round(preparedQuantity * 1000) / 1000,
        prepared_unit: 'Litre',
        notes: notes || null,
        status: 'Draft'
      };

                  let preparationId = editingPreparationId;

      if (preparationId) {
        let updateQuery = client
          .from(TABLES.preparations)
          .update(payload)
          .eq('id', preparationId)
          .eq('status', 'Draft');

        if (!isCEO()) {
          updateQuery = updateQuery.eq('created_by', currentUser.id);
        }

        const { data, error } = await updateQuery
          .select('id')
          .maybeSingle();

        if (error) throw error;
        if (!data) {
          throw new Error('Modification refusée. Vérifiez que ce Draft peut encore être modifié.');
        }

        preparationId = data.id;

      } else {
        const newPreparation = {
          ...payload,
          preparation_code: makePreparationCode(),
          version: 1,
          created_by: currentUser.id
        };

        const { data, error } = await client
          .from(TABLES.preparations)
          .insert(newPreparation)
          .select('id')
          .single();

        if (error) throw error;
        if (!data) {
          throw new Error('Supabase n’a pas confirmé la création du Draft.');
        }

        preparationId = data.id;
      }

      editingPreparationId = preparationId;

      editingPreparationId = preparationId;
      if (andSend) {
        const confirmed = confirm(
          'Confirmer Send to Sales ?\n\n' +
'Code : ' + colorCode + '\n' +
'Quantité finale : ' + qty(preparedQuantity) + ' L\n' +
'Quantité source à réserver : ' + qty(sourceDeduction) + ' ' + product.unit + '\n\n' +
'Le stock Inventory ne sera pas encore déduit. La préparation sera envoyée aux ventes pour confirmation de réception.'
        );
        if (!confirmed) {
          notice('Draft enregistré. Aucune déduction de stock effectuée.');
          await loadAll();
          return;
        }
        const { data: sent, error: sendError } = await client.rpc(SEND_RPC, {
          p_preparation_id: preparationId
        });
        if (sendError) throw sendError;
        if (!sent || sent.success !== true) throw new Error('Supabase n’a pas confirmé l’envoi de la préparation.');
        clearForm();
                notice(sent.already_reserved ? 'Cette préparation est déjà en attente de confirmation.' : 'Préparation envoyée aux ventes. Le stock Inventory reste inchangé jusqu’à la confirmation de réception.');
      } else {
        clearForm();
        notice('Draft enregistré. Le stock Inventory n’a pas été modifié.');
      }

      await loadAll();
    } catch (error) {
      notice('Erreur : ' + (error.message || error), true);
    } finally {
      setBusy(false);
    }
  }

  async function sendExistingPreparation(id) {
    if (busy) return;
    const confirmed = confirm('Envoyer cette préparation aux ventes ? Le stock Inventory ne sera pas encore déduit. Sales devra confirmer la réception.');
    if (!confirmed) return;
    setBusy(true);
    try {
      const { data, error } = await db().rpc(SEND_RPC, { p_preparation_id: Number(id) });
      if (error) throw error;
      if (!data || data.success !== true) throw new Error('Envoi non confirmé par Supabase.');
      notice(data.already_reserved ? 'Cette préparation est déjà en attente de confirmation.' : 'Préparation envoyée aux ventes. En attente de confirmation de réception.');
      await loadAll();
    } catch (error) {
      notice('Impossible d’envoyer la préparation : ' + error.message, true);
    } finally {
      setBusy(false);
    }
  }
     async function confirmExistingPreparation(id) {
    if (busy) return;
    if (!canConfirmReceipt()) {
      notice('Seuls Sales et le CEO peuvent confirmer la réception.', true);
      return;
    }

    const confirmed = confirm(
      'Confirmer la réception de cette préparation ?\n\n' +
      'Les quantités réservées seront déduites définitivement d’Inventory ' +
      'et le lot sera ajouté au stock Mixing Paint.'
    );
    if (!confirmed) return;

    setBusy(true);
    try {
      const { data, error } = await db().rpc(CONFIRM_RPC, {
        p_preparation_id: Number(id)
      });

      if (error) throw error;
      if (!data || data.success !== true) {
        throw new Error('Confirmation non acceptée par Supabase.');
      }

      notice(
        data.already_confirmed
          ? 'Cette préparation était déjà confirmée. Aucune seconde déduction.'
          : 'Réception confirmée. Inventory a été déduit et le stock Mixing Paint a été créé.'
      );

      await loadAll();
    } catch (error) {
      notice('Impossible de confirmer la réception : ' + error.message, true);
    } finally {
      setBusy(false);
    }
  }

  async function editPreparation(id) {
    try {
      const { data, error } = await db()
        .from(TABLES.preparations)
        .select('id,color_code,source_product_id,prepared_quantity,notes,status,created_by')
        .eq('id', Number(id))
        .maybeSingle();
      if (error) throw error;
      if (!data || data.status !== 'Draft' ||
    (!isCEO() && data.created_by !== currentUser.id)) {
  throw new Error('Le Mixer ne peut modifier que ses propres Drafts. Le CEO peut modifier tous les Drafts.');
}
      editingPreparationId = data.id;
      $('mpColorCode').value = data.color_code || '';
      $('mpSourceProduct').value = String(data.source_product_id || '');
      $('mpPreparedQuantity').value = data.prepared_quantity || '';
      $('mpNotes').value = data.notes || '';
      $('mpFormTitle').textContent = 'Modifier le Draft ' + data.id;
      $('mpSaveDraft').textContent = 'Update Draft';
      updateSourcePreview();
      $('mpPreparationPanel').scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (error) {
      notice('Impossible de charger ce Draft : ' + error.message, true);
    }
  }

  async function handlePreparationAction(event) {
    const button = event.target.closest('button[data-action]');
    if (!button) return;
    const id = button.getAttribute('data-id');
    const action = button.getAttribute('data-action');
    if (action === 'send') await sendExistingPreparation(id);
if (action === 'confirm') await confirmExistingPreparation(id);
if (action === 'edit') await editPreparation(id);
  }

  async function loadPreparations() {
    const { data, error } = await db()
      .from(TABLES.preparations)
      .select('id,preparation_code,color_code,version,source_product_id,source_quantity_deducted,source_unit,prepared_quantity,prepared_unit,status,created_by,created_at,sent_at,notes')
      .order('created_at', { ascending: false })
      .limit(200);
    if (error) throw error;

    const productNames = new Map(sourceProducts.map((product) => [String(product.id), product.name]));
    const rows = data || [];
    $('mpPreparationRows').innerHTML = rows.length ? rows.map((item) => {
      const canEdit = item.status === 'Draft' &&
  (isCEO() || (isMixer() && item.created_by === currentUser.id));
const isEditableDraft = canEdit;
const canSend = isEditableDraft;
const canConfirm = item.status === 'AwaitingConfirmation' && canConfirmReceipt();

const actions = [
  isEditableDraft ? '<button class="mp-btn secondary" type="button" data-action="edit" data-id="' + esc(item.id) + '">Edit</button>' : '',
  canSend ? '<button class="mp-btn" type="button" data-action="send" data-id="' + esc(item.id) + '">Send to Sales</button>' : '',
  canConfirm ? '<button class="mp-btn" type="button" data-action="confirm" data-id="' + esc(item.id) + '">Confirm Receipt</button>' : ''
].filter(Boolean).join(' ');
      return '<tr>' +
        '<td>' + esc(item.preparation_code) + '</td>' +
        '<td>' + esc(item.color_code) + '</td>' +
        '<td>' + esc(item.version) + '</td>' +
        '<td>' + qty(item.prepared_quantity) + ' ' + esc(item.prepared_unit) + '</td>' +
        '<td>' + esc(productNames.get(String(item.source_product_id)) || ('Product #' + item.source_product_id)) + '<br><span class="mp-muted">Déduction : ' + qty(item.source_quantity_deducted) + ' ' + esc(item.source_unit) + '</span></td>' +
        '<td><span class="mp-chip">' + esc(
  item.status === 'Draft' ? 'Brouillon' :
  item.status === 'AwaitingConfirmation' ? 'En attente de réception' :
  item.status === 'Received' ? 'Réception confirmée' :
  item.status === 'Sent' ? 'Envoyée (ancienne confirmation)' :
  item.status
) + '</span></td>' +
        '<td>' + esc(dateTime(item.created_at)) + '</td>' +
        '<td>' + (actions || '—') + '</td>' +
      '</tr>';
    }).join('') : '<tr><td colspan="8">Aucune préparation enregistrée.</td></tr>';
  }

  async function loadBatches() {
    const { data, error } = await db()
      .from(TABLES.batches)
      .select('id,preparation_id,color_code,version,initial_quantity,remaining_quantity,unit,created_at')
      .order('created_at', { ascending: false })
      .limit(300);
    if (error) throw error;
    const rows = data || [];
    $('mpBatchRows').innerHTML = rows.length ? rows.map((batch) =>
      '<tr><td>' + esc(batch.color_code) + '</td><td>#' + esc(batch.preparation_id) + '</td><td>' + esc(batch.version) + '</td><td>' + qty(batch.initial_quantity) + '</td><td><strong>' + qty(batch.remaining_quantity) + '</strong></td><td>' + esc(batch.unit) + '</td><td>' + esc(dateTime(batch.created_at)) + '</td></tr>'
    ).join('') : '<tr><td colspan="7">Aucun lot Mixing Paint disponible.</td></tr>';

    const totals = new Map();
    rows.forEach((batch) => totals.set(batch.color_code, (totals.get(batch.color_code) || 0) + number(batch.remaining_quantity)));
    $('mpColorTotals').textContent = totals.size
      ? 'Total disponible par code couleur : ' + Array.from(totals.entries()).map(([code, total]) => code + ' : ' + qty(total) + ' L').join(' | ')
      : 'Aucun stock disponible.';
  }

  async function loadMovements() {
    const { data, error } = await db()
      .from(TABLES.movements)
      .select('id,batch_id,preparation_id,sale_id,movement_type,quantity,event_key,notes,created_at,batch:cwb_mixing_stock_batches(color_code)')
      .order('created_at', { ascending: false })
      .limit(300);
    if (error) throw error;
    const rows = data || [];
    $('mpMovementRows').innerHTML = rows.length ? rows.map((movement) =>
      '<tr><td>' + esc(dateTime(movement.created_at)) + '</td><td>' + esc(movement.movement_type) + '</td><td>' + esc(movement.batch && movement.batch.color_code ? movement.batch.color_code : '—') + '</td><td>' + qty(movement.quantity) + ' L</td><td>' + esc(movement.event_key) + '</td><td>' + esc(movement.notes || '') + '</td></tr>'
    ).join('') : '<tr><td colspan="6">Aucun mouvement enregistré.</td></tr>';
  }
   
  async function searchExistingPaint(colorCode, outputId) {
    const code = String(colorCode || '').trim();
    const output = $(outputId);
    if (!output) return;

    if (!code) {
      output.textContent = 'Saisissez un code couleur.';
      return;
    }

    output.textContent = 'Recherche en cours...';

    try {
      const { data, error } = await db()
        .from(TABLES.batches)
        .select('id,preparation_id,color_code,version,initial_quantity,remaining_quantity,unit,created_at')
        .ilike('color_code', code)
        .order('version', { ascending: false });

      if (error) throw error;

      const rows = data || [];
      const available = rows.filter(
        batch => number(batch.remaining_quantity) > 0
      );

      if (!rows.length) {
        output.textContent = 'Aucun lot trouvé pour ' + code + '.';
        return;
      }

      const tableRows = rows.map(batch =>
        '<tr><td>' + esc(batch.color_code) +
        '</td><td>V' + esc(batch.version) +
        '</td><td>' + qty(batch.remaining_quantity) +
        ' ' + esc(batch.unit) +
        '</td><td>' +
        (number(batch.remaining_quantity) > 0 ? 'Disponible' : 'Épuisé') +
        '</td></tr>'
      ).join('');

      output.innerHTML =
        '<strong>' + esc(code) + ' : ' +
        qty(available.reduce((sum, batch) =>
          sum + number(batch.remaining_quantity), 0)) +
        ' L disponible(s)</strong>' +
        '<div style="overflow-x:auto;margin-top:7px">' +
        '<table style="width:100%;border-collapse:collapse">' +
        '<thead><tr><th>Code</th><th>Version</th><th>Stock restant</th><th>Statut</th></tr></thead>' +
        '<tbody>' + tableRows + '</tbody></table></div>';

    } catch (error) {
      output.textContent = 'Erreur de recherche : ' + error.message;
    }
  }
  async function loadAll() {
    if (!db()) return;
    try {
      await Promise.all([loadProducts(), loadPreparations(), loadBatches(), loadMovements()]);
    } catch (error) {
      notice('Erreur de chargement : ' + error.message, true);
    }
  }

  function init() {
    mount();
    if (initialized) {
      loadAll();
      return;
    }
    initialized = true;
    (async () => {
      try {
        await loadIdentity();
        if (!isMixer() && !isCEO()) $('mpPreparationPanel').style.display = 'none';
        await loadAll();
      } catch (error) {
        notice('Initialisation Mixing Paint : ' + error.message, true);
      }
    })();
  }
     window.cwbSearchExistingPaint = searchExistingPaint;

  window.cwbMixingPaintInit = init;
})();
