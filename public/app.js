// LayerCraft - Image Composition Tool
(function () {
  'use strict';

  // === State ===
  let canvas;
  let currentProjectId = null;
  let layerCounter = 0;

  // === Initialize ===
  function init() {
    canvas = new fabric.Canvas('main-canvas', {
      width: 800,
      height: 600,
      backgroundColor: '#ffffff',
      preserveObjectStacking: true,
      selection: true,
    });

    updateCanvasSizeDisplay();
    bindEvents();
    updateLayersList();
    updateJSON();
  }

  // === Toast Notifications ===
  function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => {
      toast.style.animation = 'toast-out 0.2s ease forwards';
      setTimeout(() => toast.remove(), 200);
    }, 2500);
  }

  // === File Upload ===
  function handleFiles(files) {
    Array.from(files).forEach((file) => {
      if (!file.type.startsWith('image/')) return;

      const formData = new FormData();
      formData.append('image', file);

      fetch('/api/upload', { method: 'POST', body: formData })
        .then((r) => r.json())
        .then((data) => {
          if (data.error) {
            showToast(data.error, 'error');
            return;
          }
          addImageToCanvas(data.url, data.originalName);
        })
        .catch(() => showToast('Upload failed', 'error'));
    });
  }

  function addImageToCanvas(url, name) {
    fabric.Image.fromURL(
      url,
      function (img) {
        if (!img || !img.width) {
          showToast('Failed to load image', 'error');
          return;
        }

        // Scale down large images to fit canvas
        const maxW = canvas.width * 0.8;
        const maxH = canvas.height * 0.8;
        let scale = 1;
        if (img.width > maxW || img.height > maxH) {
          scale = Math.min(maxW / img.width, maxH / img.height);
        }

        layerCounter++;
        const layerName = name || `Layer ${layerCounter}`;

        img.set({
          left: canvas.width / 2,
          top: canvas.height / 2,
          originX: 'center',
          originY: 'center',
          scaleX: scale,
          scaleY: scale,
          layerName: layerName,
          layerId: `layer-${Date.now()}-${layerCounter}`,
          isDynamic: false,
          cornerColor: '#3b82f6',
          cornerStrokeColor: '#3b82f6',
          cornerSize: 10,
          transparentCorners: false,
          borderColor: '#3b82f6',
          borderScaleFactor: 2,
        });

        canvas.add(img);
        canvas.setActiveObject(img);
        canvas.renderAll();
        updateLayersList();
        updateJSON();
        showToast(`Added: ${layerName}`, 'success');
      },
      { crossOrigin: 'anonymous' }
    );
  }

  // === Layers List ===
  function updateLayersList() {
    const list = document.getElementById('layers-list');
    const countEl = document.getElementById('layer-count');
    const objects = canvas.getObjects();
    countEl.textContent = objects.length;

    list.innerHTML = '';

    // Display layers in reverse order (top layer first in list)
    for (let i = objects.length - 1; i >= 0; i--) {
      const obj = objects[i];
      const li = document.createElement('li');
      li.className = 'layer-item';
      if (canvas.getActiveObject() === obj) {
        li.classList.add('selected');
      }

      // Thumbnail
      const thumb = document.createElement('div');
      thumb.className = 'layer-thumb';
      if (obj.type === 'image' && obj._element) {
        const thumbImg = document.createElement('img');
        thumbImg.src = obj._element.src;
        thumb.appendChild(thumbImg);
      }

      // Name
      const nameSpan = document.createElement('span');
      nameSpan.className = 'layer-name';
      nameSpan.textContent = obj.layerName || `Object ${i + 1}`;

      // Visibility button
      const visBtn = document.createElement('button');
      visBtn.className = `layer-visibility-btn ${obj.visible === false ? 'hidden' : ''}`;
      visBtn.innerHTML = obj.visible === false ? '&#9673;' : '&#9679;';
      visBtn.title = obj.visible === false ? 'Show' : 'Hide';
      visBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        obj.set('visible', !obj.visible);
        canvas.renderAll();
        updateLayersList();
        updateProperties();
      });

      // Controls (UP / DOWN arrows)
      const controls = document.createElement('div');
      controls.className = 'layer-controls';

      // UP button = higher z-index (bring forward)
      const upBtn = document.createElement('button');
      upBtn.className = 'layer-order-btn';
      upBtn.innerHTML = '&#9650;';
      upBtn.title = 'Bring Forward (higher z-index)';
      upBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        moveLayerUp(obj);
      });

      // DOWN button = lower z-index (send backward)
      const downBtn = document.createElement('button');
      downBtn.className = 'layer-order-btn';
      downBtn.innerHTML = '&#9660;';
      downBtn.title = 'Send Backward (lower z-index)';
      downBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        moveLayerDown(obj);
      });

      controls.appendChild(upBtn);
      controls.appendChild(downBtn);

      li.appendChild(thumb);
      li.appendChild(nameSpan);
      li.appendChild(visBtn);
      li.appendChild(controls);

      li.addEventListener('click', () => {
        canvas.setActiveObject(obj);
        canvas.renderAll();
        updateLayersList();
        updateProperties();
      });

      list.appendChild(li);
    }
  }

  function moveLayerUp(obj) {
    const objects = canvas.getObjects();
    const idx = objects.indexOf(obj);
    if (idx < objects.length - 1) {
      canvas.moveTo(obj, idx + 1);
      canvas.renderAll();
      updateLayersList();
      updateJSON();
    }
  }

  function moveLayerDown(obj) {
    const objects = canvas.getObjects();
    const idx = objects.indexOf(obj);
    if (idx > 0) {
      canvas.moveTo(obj, idx - 1);
      canvas.renderAll();
      updateLayersList();
      updateJSON();
    }
  }

  // === Properties Panel ===
  function updateProperties() {
    const obj = canvas.getActiveObject();
    const noSelection = document.getElementById('no-selection');
    const propsForm = document.getElementById('props-form');

    if (!obj || obj.type === 'activeSelection') {
      noSelection.style.display = '';
      propsForm.style.display = 'none';
      return;
    }

    noSelection.style.display = 'none';
    propsForm.style.display = '';

    document.getElementById('prop-name').value = obj.layerName || '';
    document.getElementById('prop-x').value = Math.round(obj.left);
    document.getElementById('prop-y').value = Math.round(obj.top);
    document.getElementById('prop-width').value = Math.round(obj.getScaledWidth());
    document.getElementById('prop-height').value = Math.round(obj.getScaledHeight());
    document.getElementById('prop-rotation').value = Math.round(obj.angle || 0);
    document.getElementById('prop-rotation-slider').value = Math.round(obj.angle || 0);
    document.getElementById('prop-opacity').value = Math.round((obj.opacity || 1) * 100);
    document.getElementById('prop-opacity-slider').value = Math.round((obj.opacity || 1) * 100);
    document.getElementById('prop-dynamic').checked = obj.isDynamic || false;
    document.getElementById('prop-visible').checked = obj.visible !== false;
  }

  function bindPropertyInputs() {
    // Name
    document.getElementById('prop-name').addEventListener('input', (e) => {
      const obj = canvas.getActiveObject();
      if (obj) {
        obj.layerName = e.target.value;
        updateLayersList();
        updateJSON();
      }
    });

    // Position X
    document.getElementById('prop-x').addEventListener('change', (e) => {
      const obj = canvas.getActiveObject();
      if (obj) {
        obj.set('left', parseInt(e.target.value) || 0);
        canvas.renderAll();
        updateJSON();
      }
    });

    // Position Y
    document.getElementById('prop-y').addEventListener('change', (e) => {
      const obj = canvas.getActiveObject();
      if (obj) {
        obj.set('top', parseInt(e.target.value) || 0);
        canvas.renderAll();
        updateJSON();
      }
    });

    // Width
    document.getElementById('prop-width').addEventListener('change', (e) => {
      const obj = canvas.getActiveObject();
      if (!obj) return;
      const newW = parseInt(e.target.value) || 1;
      const lockRatio = document.getElementById('prop-lock-ratio').checked;
      const currentW = obj.getScaledWidth();
      const ratio = newW / currentW;
      obj.set('scaleX', obj.scaleX * ratio);
      if (lockRatio) {
        obj.set('scaleY', obj.scaleY * ratio);
        document.getElementById('prop-height').value = Math.round(obj.getScaledHeight());
      }
      canvas.renderAll();
      updateJSON();
    });

    // Height
    document.getElementById('prop-height').addEventListener('change', (e) => {
      const obj = canvas.getActiveObject();
      if (!obj) return;
      const newH = parseInt(e.target.value) || 1;
      const lockRatio = document.getElementById('prop-lock-ratio').checked;
      const currentH = obj.getScaledHeight();
      const ratio = newH / currentH;
      obj.set('scaleY', obj.scaleY * ratio);
      if (lockRatio) {
        obj.set('scaleX', obj.scaleX * ratio);
        document.getElementById('prop-width').value = Math.round(obj.getScaledWidth());
      }
      canvas.renderAll();
      updateJSON();
    });

    // Rotation slider
    document.getElementById('prop-rotation-slider').addEventListener('input', (e) => {
      const obj = canvas.getActiveObject();
      if (obj) {
        const val = parseInt(e.target.value);
        obj.set('angle', val);
        document.getElementById('prop-rotation').value = val;
        canvas.renderAll();
        updateJSON();
      }
    });

    // Rotation input
    document.getElementById('prop-rotation').addEventListener('change', (e) => {
      const obj = canvas.getActiveObject();
      if (obj) {
        const val = parseInt(e.target.value) || 0;
        obj.set('angle', val);
        document.getElementById('prop-rotation-slider').value = val;
        canvas.renderAll();
        updateJSON();
      }
    });

    // Opacity slider
    document.getElementById('prop-opacity-slider').addEventListener('input', (e) => {
      const obj = canvas.getActiveObject();
      if (obj) {
        const val = parseInt(e.target.value);
        obj.set('opacity', val / 100);
        document.getElementById('prop-opacity').value = val;
        canvas.renderAll();
        updateJSON();
      }
    });

    // Opacity input
    document.getElementById('prop-opacity').addEventListener('change', (e) => {
      const obj = canvas.getActiveObject();
      if (obj) {
        const val = Math.min(100, Math.max(0, parseInt(e.target.value) || 0));
        obj.set('opacity', val / 100);
        document.getElementById('prop-opacity-slider').value = val;
        e.target.value = val;
        canvas.renderAll();
        updateJSON();
      }
    });

    // Dynamic toggle
    document.getElementById('prop-dynamic').addEventListener('change', (e) => {
      const obj = canvas.getActiveObject();
      if (obj) {
        obj.isDynamic = e.target.checked;
        updateJSON();
      }
    });

    // Visible toggle
    document.getElementById('prop-visible').addEventListener('change', (e) => {
      const obj = canvas.getActiveObject();
      if (obj) {
        obj.set('visible', e.target.checked);
        canvas.renderAll();
        updateLayersList();
      }
    });

    // Duplicate
    document.getElementById('btn-duplicate').addEventListener('click', () => {
      const obj = canvas.getActiveObject();
      if (!obj) return;
      obj.clone(function (cloned) {
        layerCounter++;
        cloned.set({
          left: obj.left + 20,
          top: obj.top + 20,
          layerName: (obj.layerName || 'Layer') + ' copy',
          layerId: `layer-${Date.now()}-${layerCounter}`,
          isDynamic: obj.isDynamic || false,
        });
        canvas.add(cloned);
        canvas.setActiveObject(cloned);
        canvas.renderAll();
        updateLayersList();
        updateJSON();
        showToast('Layer duplicated', 'success');
      });
    });

    // Delete
    document.getElementById('btn-delete').addEventListener('click', () => {
      const obj = canvas.getActiveObject();
      if (!obj) return;
      const name = obj.layerName || 'Layer';
      canvas.remove(obj);
      canvas.renderAll();
      updateLayersList();
      updateProperties();
      updateJSON();
      showToast(`Deleted: ${name}`, 'info');
    });
  }

  // === JSON Viewer ===
  function updateJSON() {
    const viewer = document.getElementById('json-viewer');
    const objects = canvas.getObjects();
    const jsonData = {
      canvas: {
        width: canvas.width,
        height: canvas.height,
        backgroundColor: canvas.backgroundColor,
      },
      layers: objects.map((obj, idx) => ({
        id: obj.layerId,
        name: obj.layerName || `Layer ${idx + 1}`,
        type: obj.type,
        position: { x: Math.round(obj.left), y: Math.round(obj.top) },
        size: {
          width: Math.round(obj.getScaledWidth()),
          height: Math.round(obj.getScaledHeight()),
        },
        rotation: Math.round(obj.angle || 0),
        opacity: Math.round((obj.opacity || 1) * 100),
        visible: obj.visible !== false,
        dynamic: obj.isDynamic || false,
        zIndex: idx,
        src: obj.type === 'image' && obj._element ? obj._element.src : undefined,
      })),
    };
    viewer.textContent = JSON.stringify(jsonData, null, 2);
  }

  function copyJSON() {
    const text = document.getElementById('json-viewer').textContent;
    navigator.clipboard.writeText(text).then(
      () => showToast('JSON copied to clipboard', 'success'),
      () => showToast('Failed to copy', 'error')
    );
  }

  // === Canvas Settings ===
  function resizeCanvas() {
    const w = parseInt(document.getElementById('canvas-width').value) || 800;
    const h = parseInt(document.getElementById('canvas-height').value) || 600;
    canvas.setDimensions({ width: w, height: h });
    updateCanvasSizeDisplay();
    updateJSON();
    showToast(`Canvas: ${w} x ${h}`, 'info');
  }

  function updateCanvasSizeDisplay() {
    document.getElementById('canvas-size-display').textContent = `${canvas.width} x ${canvas.height}`;
  }

  // === Save / Load Projects ===
  function getProjectData() {
    const objects = canvas.getObjects();
    return {
      layers: objects.map((obj) => {
        const base = {
          type: obj.type,
          left: obj.left,
          top: obj.top,
          scaleX: obj.scaleX,
          scaleY: obj.scaleY,
          angle: obj.angle,
          opacity: obj.opacity,
          visible: obj.visible,
          originX: obj.originX,
          originY: obj.originY,
          layerName: obj.layerName,
          layerId: obj.layerId,
          isDynamic: obj.isDynamic,
        };
        if (obj.type === 'image' && obj._element) {
          base.src = obj._element.src;
        }
        return base;
      }),
      backgroundColor: canvas.backgroundColor,
    };
  }

  function saveProject() {
    const modal = document.getElementById('save-modal');
    const nameInput = document.getElementById('save-project-name');
    nameInput.value = currentProjectId ? nameInput.value : '';
    modal.style.display = '';
    nameInput.focus();
  }

  function confirmSave() {
    const name = document.getElementById('save-project-name').value.trim();
    if (!name) {
      showToast('Enter a project name', 'error');
      return;
    }

    const data = getProjectData();
    // Generate thumbnail
    const thumbnail = canvas.toDataURL({ format: 'png', quality: 0.3, multiplier: 0.2 });

    const payload = {
      name,
      canvasWidth: canvas.width,
      canvasHeight: canvas.height,
      data,
      thumbnail,
    };

    const url = currentProjectId ? `/api/projects/${currentProjectId}` : '/api/projects';
    const method = currentProjectId ? 'PUT' : 'POST';

    fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
      .then((r) => r.json())
      .then((result) => {
        if (result.id) currentProjectId = result.id;
        closeSaveModal();
        showToast('Project saved!', 'success');
      })
      .catch(() => showToast('Save failed', 'error'));
  }

  function closeSaveModal() {
    document.getElementById('save-modal').style.display = 'none';
  }

  function openLoadModal() {
    const modal = document.getElementById('load-modal');
    modal.style.display = '';
    loadProjectList();
  }

  function closeLoadModal() {
    document.getElementById('load-modal').style.display = 'none';
  }

  function loadProjectList() {
    fetch('/api/projects')
      .then((r) => r.json())
      .then((projects) => {
        const list = document.getElementById('project-list');
        const noProjects = document.getElementById('no-projects');

        if (projects.length === 0) {
          list.innerHTML = '';
          noProjects.style.display = '';
          return;
        }

        noProjects.style.display = 'none';
        list.innerHTML = projects
          .map(
            (p) => `
          <div class="project-item" data-id="${p.id}">
            <div class="project-thumb">
              ${p.thumbnail ? `<img src="${p.thumbnail}" alt="">` : ''}
            </div>
            <div class="project-info">
              <div class="name">${escapeHtml(p.name)}</div>
              <div class="meta">${p.canvas_width}x${p.canvas_height} &middot; ${formatDate(p.updated_at)}</div>
            </div>
            <button class="project-delete-btn" data-id="${p.id}" title="Delete project">Delete</button>
          </div>
        `
          )
          .join('');

        // Bind click to load
        list.querySelectorAll('.project-item').forEach((item) => {
          item.addEventListener('click', (e) => {
            if (e.target.classList.contains('project-delete-btn')) return;
            loadProject(item.dataset.id);
          });
        });

        // Bind delete buttons
        list.querySelectorAll('.project-delete-btn').forEach((btn) => {
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            deleteProject(btn.dataset.id);
          });
        });
      })
      .catch(() => showToast('Failed to load projects', 'error'));
  }

  function loadProject(id) {
    fetch(`/api/projects/${id}`)
      .then((r) => r.json())
      .then((project) => {
        canvas.clear();
        canvas.setDimensions({
          width: project.canvas_width,
          height: project.canvas_height,
        });
        document.getElementById('canvas-width').value = project.canvas_width;
        document.getElementById('canvas-height').value = project.canvas_height;

        if (project.data.backgroundColor) {
          canvas.backgroundColor = project.data.backgroundColor;
        }

        currentProjectId = project.id;
        document.getElementById('save-project-name').value = project.name;

        // Load layers
        const layers = project.data.layers || [];
        let loaded = 0;

        if (layers.length === 0) {
          canvas.renderAll();
          updateLayersList();
          updateJSON();
          updateCanvasSizeDisplay();
          closeLoadModal();
          showToast(`Loaded: ${project.name}`, 'success');
          return;
        }

        layers.forEach((layerData) => {
          if (layerData.type === 'image' && layerData.src) {
            fabric.Image.fromURL(
              layerData.src,
              function (img) {
                if (img && img.width) {
                  img.set({
                    left: layerData.left,
                    top: layerData.top,
                    scaleX: layerData.scaleX,
                    scaleY: layerData.scaleY,
                    angle: layerData.angle || 0,
                    opacity: layerData.opacity != null ? layerData.opacity : 1,
                    visible: layerData.visible !== false,
                    originX: layerData.originX || 'center',
                    originY: layerData.originY || 'center',
                    layerName: layerData.layerName,
                    layerId: layerData.layerId,
                    isDynamic: layerData.isDynamic || false,
                    cornerColor: '#3b82f6',
                    cornerStrokeColor: '#3b82f6',
                    cornerSize: 10,
                    transparentCorners: false,
                    borderColor: '#3b82f6',
                    borderScaleFactor: 2,
                  });
                  canvas.add(img);
                }
                loaded++;
                if (loaded === layers.length) {
                  canvas.renderAll();
                  updateLayersList();
                  updateJSON();
                  updateCanvasSizeDisplay();
                  closeLoadModal();
                  showToast(`Loaded: ${project.name}`, 'success');
                }
              },
              { crossOrigin: 'anonymous' }
            );
          } else {
            loaded++;
            if (loaded === layers.length) {
              canvas.renderAll();
              updateLayersList();
              updateJSON();
              updateCanvasSizeDisplay();
              closeLoadModal();
              showToast(`Loaded: ${project.name}`, 'success');
            }
          }
        });
      })
      .catch(() => showToast('Failed to load project', 'error'));
  }

  function deleteProject(id) {
    if (!confirm('Delete this project?')) return;
    fetch(`/api/projects/${id}`, { method: 'DELETE' })
      .then((r) => r.json())
      .then(() => {
        if (currentProjectId == id) currentProjectId = null;
        loadProjectList();
        showToast('Project deleted', 'info');
      })
      .catch(() => showToast('Delete failed', 'error'));
  }

  // === Export PNG ===
  function exportPNG() {
    // Deselect all to remove selection handles
    canvas.discardActiveObject();
    canvas.renderAll();

    const dataURL = canvas.toDataURL({ format: 'png', multiplier: 1 });

    // Create download link
    const link = document.createElement('a');
    link.download = `layercraft-export-${Date.now()}.png`;
    link.href = dataURL;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    showToast('PNG exported!', 'success');
  }

  // === New Project ===
  function newProject() {
    if (canvas.getObjects().length > 0) {
      if (!confirm('Start a new project? Unsaved changes will be lost.')) return;
    }
    canvas.clear();
    canvas.backgroundColor = '#ffffff';
    canvas.setDimensions({ width: 800, height: 600 });
    document.getElementById('canvas-width').value = 800;
    document.getElementById('canvas-height').value = 600;
    canvas.renderAll();
    currentProjectId = null;
    layerCounter = 0;
    updateLayersList();
    updateProperties();
    updateJSON();
    updateCanvasSizeDisplay();
    showToast('New project', 'info');
  }

  // === Utility ===
  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  function formatDate(dateStr) {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    return d.toLocaleDateString() + ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  // === Event Bindings ===
  function bindEvents() {
    // Canvas events
    canvas.on('selection:created', () => {
      updateProperties();
      updateLayersList();
    });
    canvas.on('selection:updated', () => {
      updateProperties();
      updateLayersList();
    });
    canvas.on('selection:cleared', () => {
      updateProperties();
      updateLayersList();
    });
    canvas.on('object:modified', () => {
      updateProperties();
      updateJSON();
    });
    canvas.on('object:moving', () => updateProperties());
    canvas.on('object:scaling', () => updateProperties());
    canvas.on('object:rotating', () => updateProperties());

    // Upload zone
    const uploadZone = document.getElementById('upload-zone');
    const fileInput = document.getElementById('file-input');

    uploadZone.addEventListener('click', () => fileInput.click());

    uploadZone.addEventListener('dragover', (e) => {
      e.preventDefault();
      uploadZone.classList.add('dragover');
    });

    uploadZone.addEventListener('dragleave', () => {
      uploadZone.classList.remove('dragover');
    });

    uploadZone.addEventListener('drop', (e) => {
      e.preventDefault();
      uploadZone.classList.remove('dragover');
      handleFiles(e.dataTransfer.files);
    });

    fileInput.addEventListener('change', (e) => {
      handleFiles(e.target.files);
      e.target.value = '';
    });

    // Header buttons
    document.getElementById('btn-new').addEventListener('click', newProject);
    document.getElementById('btn-save').addEventListener('click', saveProject);
    document.getElementById('btn-load').addEventListener('click', openLoadModal);
    document.getElementById('btn-export').addEventListener('click', exportPNG);

    // JSON copy
    document.getElementById('btn-copy-json').addEventListener('click', copyJSON);

    // Canvas settings
    document.getElementById('btn-resize-canvas').addEventListener('click', resizeCanvas);

    document.getElementById('canvas-bg-color').addEventListener('input', (e) => {
      if (!document.getElementById('canvas-transparent').checked) {
        canvas.backgroundColor = e.target.value;
        canvas.renderAll();
        updateJSON();
      }
    });

    document.getElementById('canvas-transparent').addEventListener('change', (e) => {
      if (e.target.checked) {
        canvas.backgroundColor = null;
      } else {
        canvas.backgroundColor = document.getElementById('canvas-bg-color').value;
      }
      canvas.renderAll();
      updateJSON();
    });

    // Property inputs
    bindPropertyInputs();

    // Load modal
    document.getElementById('modal-close').addEventListener('click', closeLoadModal);
    document.querySelector('#load-modal .modal-overlay').addEventListener('click', closeLoadModal);

    // Save modal
    document.getElementById('save-modal-close').addEventListener('click', closeSaveModal);
    document.querySelector('#save-modal .modal-overlay').addEventListener('click', closeSaveModal);
    document.getElementById('btn-save-confirm').addEventListener('click', confirmSave);
    document.getElementById('btn-save-cancel').addEventListener('click', closeSaveModal);
    document.getElementById('save-project-name').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') confirmSave();
    });

    // Keyboard shortcuts
    document.addEventListener('keydown', (e) => {
      // Delete key
      if ((e.key === 'Delete' || e.key === 'Backspace') && !e.target.matches('input, textarea')) {
        const obj = canvas.getActiveObject();
        if (obj) {
          canvas.remove(obj);
          canvas.renderAll();
          updateLayersList();
          updateProperties();
          updateJSON();
        }
      }
    });
  }

  // === Start ===
  document.addEventListener('DOMContentLoaded', init);
})();
