// Variables globales
let cart = [];
let currentClient = null;
const CSRF_TOKEN = getCookie('csrftoken'); // Obtenemos el token CSRF

// Función para obtener el token CSRF de las cookies
function getCookie(name) {
    let cookieValue = null;
    if (document.cookie && document.cookie !== '') {
        const cookies = document.cookie.split(';');
        for (let i = 0; i < cookies.length; i++) {
            const cookie = cookies[i].trim();
            // Does this cookie string begin with the name we want?
            if (cookie.substring(0, name.length + 1) === (name + '=')) {
                cookieValue = decodeURIComponent(cookie.substring(name.length + 1));
                break;
            }
        }
    }
    return cookieValue;
}

// Función para cancelar la venta
function cancelOrder() {
    if (confirm('¿Estás seguro de cancelar la orden actual?')) {
        cart = []; // Vacía el carrito
        currentClient = null; // Elimina el cliente seleccionado
        updateCartDisplay(); // Actualiza la vista
        document.querySelector('.btn-client').innerHTML = '<i class="bi bi-person-add"></i> Añadir Cliente'; // Restablece el botón
        document.querySelector('.btn-client').classList.remove('selected');
    }
}

// Función para actualizar el carrito visualmente
function updateCartDisplay() {
    const cartItemsContainer = document.querySelector('.cart-items');
    const subtotalDisplay = document.getElementById('subtotalDisplay');
    const itbisDisplay = document.getElementById('itbisDisplay');
    const totalDisplay = document.getElementById('totalDisplay');
    
    // Limpiar carrito
    cartItemsContainer.innerHTML = '';
    
    // Calcular totales
    let total = 0;
    cart.forEach(item => {
        total += item.price * item.quantity;
        
        // Crear elemento de item
        const itemElement = document.createElement('div');
        itemElement.className = 'cart-item';
        itemElement.innerHTML = `
            <div class="item-info">
                <div class="item-name">${item.name}</div>
                <div class="item-price">$${item.price.toFixed(2)} c/u</div>
            </div>
            <div class="item-quantity">
                <button class="quantity-btn" onclick="updateQuantity(${item.id}, -1)">-</button>
                <input type="text" class="quantity-input" value="${item.quantity}" onchange="updateQuantityInput(${item.id}, this.value)">
                <button class="quantity-btn" onclick="updateQuantity(${item.id}, 1)">+</button>
            </div>
            <div class="item-total">$${(item.price * item.quantity).toFixed(2)}</div>
            <div class="remove-item" onclick="removeItem(${item.id})">×</div>
        `;
        cartItemsContainer.appendChild(itemElement);
    });
    
    // Calcular ITBIS y total
    const itbis = total * 0.18;
    const subtotal = total - itbis;
    
    // Actualizar resumen
    subtotalDisplay.textContent = `$${subtotal.toFixed(2)}`;
    itbisDisplay.textContent = `$${itbis.toFixed(2)}`;
    totalDisplay.textContent = `$${total.toFixed(2)}`;
}

// Funciones para manejar el carrito
function addToCart(productId, productName, productPrice, productStock) {
    // Buscar si ya está en el carrito
    const existingItem = cart.find(item => item.id === productId);

    // Calcular la cantidad actual en el carrito
    const currentQuantity = existingItem ? existingItem.quantity : 0;

    // Si no hay stock suficiente, mostrar alerta y salir
    if (productStock === 0 || currentQuantity >= productStock) {
        alert('No hay stock disponible para este producto.');
        return;
    }

    if (existingItem) {
        existingItem.quantity += 1;
    } else {
        cart.push({
            id: productId,
            name: productName,
            price: productPrice,
            quantity: 1
        });
    }

    updateCartDisplay();
}

function updateQuantity(productId, change) {
    const item = cart.find(item => item.id === productId);
    if (item) {
        item.quantity += change;
        if (item.quantity <= 0) {
            cart = cart.filter(item => item.id !== productId);
        }
        updateCartDisplay();
    }
}

function updateQuantityInput(productId, newQuantity) {
    const quantity = parseInt(newQuantity) || 0;
    const item = cart.find(item => item.id === productId);
    if (item) {
        item.quantity = quantity > 0 ? quantity : 1;
        updateCartDisplay();
    }
}

function removeItem(productId) {
    cart = cart.filter(item => item.id !== productId);
    updateCartDisplay();
}

// Funciones para manejar clientes
function showClientModal() {
    document.getElementById('clientModal').style.display = 'flex'; // Usar 'flex' para centrar
    loadClients(); // Cargar la lista de clientes al abrir el modal
}

function closeClientModal() {
    document.getElementById('clientModal').style.display = 'none';
    document.getElementById('clientSearchInput').value = ''; // Limpiar búsqueda
}

function selectClient(client) {
    currentClient = client;
    const clientBtn = document.querySelector('.btn-client');
    clientBtn.innerHTML = `<i class="bi bi-person-check"></i> ${client.name}`;
    clientBtn.classList.add('selected');
    closeClientModal();
}

async function addNewClientFromModal() {
    const name = document.getElementById('clientName').value;
    const lastName = document.getElementById('clientLastName').value;
    const email = document.getElementById('clientEmail').value;
    const phone = document.getElementById('clientPhone').value;
    
    if (!name || !lastName) {
        alert('Nombre y apellidos son obligatorios');
        return;
    }

    try {
        const response = await fetch('/api/add_client/', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-CSRFToken': CSRF_TOKEN,
            },
            body: JSON.stringify({ nombre: name, apellidos: lastName, email: email, telefono: phone })
        });

        const data = await response.json();

        if (data.status === 'success') {
            alert(`Pago completado. ${data.message}`);
            const invoiceUrl = `/factura/${data.order_id}/`;
            window.open(invoiceUrl, '_blank');
            alert(data.message);
            selectClient(data.client); // Seleccionar el cliente recién creado
            document.getElementById('newClientForm').reset(); // Limpiar formulario
            loadClients(); // Recargar la lista de clientes en el modal
        } else {
            alert('Error al agregar cliente: ' + data.message);
        }
    } catch (error) {
        console.error('Error:', error);
        alert('Ocurrió un error al intentar agregar el cliente.');
    }
}

// Carga los productos dinámicamente
async function loadProducts(category = 'Todos') {
    const productGrid = document.getElementById('productGrid');
    const inventoryTableBody = document.getElementById('inventoryTableBody');
    productGrid.innerHTML = ''; // Limpiar el grid actual
    inventoryTableBody.innerHTML = ''; // Limpiar la tabla de inventario

    try {
        const response = await fetch(`/api/products/?category=${category}`);
        const products = await response.json();

        products.forEach(product => {
            // Para la vista POS (Grid)
            const productCard = document.createElement('div');
            productCard.className = 'product-card';
            const imageUrl = product.imagen_url || DEFAULT_PRODUCT_IMAGE_URL; 
            productCard.innerHTML = `
                <div class="product-image" style="background-image: url('${imageUrl}');"></div>
                <div class="product-name">${product.nombre}</div>
                <div class="product-price">$${parseFloat(product.precio).toFixed(2)}</div>
            `;
            productCard.addEventListener('click', () => addToCart(product.id, product.nombre, parseFloat(product.precio), product.stock));
            productGrid.appendChild(productCard);

            // Para la vista Inventario (Tabla)
            const inventoryRow = document.createElement('tr');
            inventoryRow.innerHTML = `
                <td style="padding: 10px;">${product.nombre}</td>
                <td style="padding: 10px; text-align: right;">$${parseFloat(product.precio).toFixed(2)}</td>
                <td style="padding: 10px; text-align: center; color: ${product.stock > 0 ? '#4CAF50' : '#ff5252'};">${product.stock}</td>
            `;
            inventoryTableBody.appendChild(inventoryRow);
        });
    } catch (error) {
        console.error('Error cargando productos:', error);
        alert('No se pudieron cargar los productos.');
    }
}

// Carga los clientes dinámicamente
async function loadClients(searchTerm = '') {
    const clientListContainer = document.getElementById('clientList');
    clientListContainer.innerHTML = ''; // Limpiar la lista actual

    try {
        const response = await fetch('/api/clients/');
        const clients = await response.json();

        const filteredClients = clients.filter(client => 
            client.name.toLowerCase().includes(searchTerm.toLowerCase())
        );

        if (filteredClients.length > 0) {
            filteredClients.forEach(client => {
                const clientItem = document.createElement('div');
                clientItem.className = 'client-item';
                clientItem.textContent = client.name;
                clientItem.onclick = () => selectClient(client);
                clientListContainer.appendChild(clientItem);
            });
        } else {
            clientListContainer.innerHTML = '<div style="padding: 10px; text-align: center; color: #666;">No se encontraron clientes.</div>';
        }

    } catch (error) {
        console.error('Error cargando clientes:', error);
        alert('No se pudieron cargar los clientes.');
    }
}

// Función para cambiar entre vista POS e Inventario
function toggleInventoryView() {
    const inventoryView = document.getElementById('inventoryView');
    const posView = document.getElementById('posView');
    const toggleBtn = document.getElementById('toggleViewBtn');
    
    if (inventoryView.style.display === 'none' || inventoryView.style.display === '') {
        inventoryView.style.display = 'block';
        posView.style.display = 'none';
        toggleBtn.innerHTML = '<i class="bi bi-grid"></i> Ver menú';
    } else {
        inventoryView.style.display = 'none';
        posView.style.display = 'block';
        toggleBtn.innerHTML = '<i class="bi bi-list-ul"></i> Ver inventario';
    }
}

function addToCartManual(productId, name, price) {
    addToCart(productId, name, price);
}

// Funciones para el modal de pago
function showPaymentModal() {
    if (cart.length === 0) {
        alert('El carrito está vacío. Agrega productos antes de pagar.');
        return;
    }

    const modal = document.getElementById('paymentModal');
    const totalElement = document.getElementById('paymentTotal');
    const currentTotal = parseFloat(document.getElementById('totalDisplay').textContent.replace('$', ''));

    totalElement.textContent = `$${currentTotal.toFixed(2)}`;
    document.getElementById('cashReceived').value = ''; // Limpiar input
    document.getElementById('paymentChange').textContent = '$0.00'; // Resetear cambio

    modal.style.display = 'flex';
    document.getElementById('cashReceived').focus();
}

function closePaymentModal() {
    document.getElementById('paymentModal').style.display = 'none';
}

function calculateChange() {
    const cashInput = document.getElementById('cashReceived');
    const totalText = document.getElementById('paymentTotal').textContent;
    const changeElement = document.getElementById('paymentChange');
    
    let cashValue = cashInput.value.replace(/[^0-9.]/g, '');
    
    const decimalParts = cashValue.split('.');
    if (decimalParts.length > 2) {
        cashValue = decimalParts[0] + '.' + decimalParts.slice(1).join('');
    }
    
    cashInput.value = cashValue;
    
    const total = parseFloat(totalText.replace('$', '')) || 0;
    const cashReceived = parseFloat(cashValue) || 0;
    const change = cashReceived - total;
    
    if (change >= 0) {
        changeElement.textContent = `$${change.toFixed(2)}`;
        changeElement.style.color = '#4CAF50';
    } else {
        changeElement.textContent = `-$${Math.abs(change).toFixed(2)}`;
        changeElement.style.color = '#ff5252';
    }
}

function appendNumber(num) {
    const input = document.getElementById('cashReceived');
    const currentValue = input.value;
    
    if (num === '.' && currentValue.includes('.')) {
        return;
    }
    
    if (currentValue === '0' && num !== '.') {
        input.value = num;
    } else {
        input.value += num;
    }
    
    calculateChange();
}

function clearCashInput() {
    document.getElementById('cashReceived').value = '0';
    calculateChange();
}

async function completePayment() {
    const cashInput = document.getElementById('cashReceived');
    const totalText = document.getElementById('paymentTotal').textContent;
    const total = parseFloat(totalText.replace('$', '')) || 0;
    const cashReceived = parseFloat(cashInput.value) || 0;
    
    if (cashReceived < total) {
        alert('El efectivo recibido es menor que el total a pagar.');
        return;
    }

    const orderData = {
        cart: cart,
        client: currentClient,
        total: total // Envía el total calculado por JS, Django lo recalculará para validar
    };

    try {
        const response = await fetch('/api/process_order/', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-CSRFToken': CSRF_TOKEN,
            },
            body: JSON.stringify(orderData)
        });

        const data = await response.json();

        if (data.status === 'success') {
            alert(`Pago completado. Cambio: $${(cashReceived - total).toFixed(2)}\n${data.message}`);
    
            // Abrir la factura en una nueva pestaña
            if (data.order_id) {
                window.open(`/factura/${data.order_id}/`, '_blank');
            }

            // Limpiar carrito y cerrar modal
            cart = [];
            currentClient = null;
            updateCartDisplay();
            closePaymentModal();
            loadProducts(); // Recargar productos para reflejar el stock
            
            // Restablecer botón de cliente
            document.querySelector('.btn-client').innerHTML = '<i class="bi bi-person-add"></i> Añadir Cliente';
            document.querySelector('.btn-client').classList.remove('selected');
        } else {
            alert('Error al procesar el pago: ' + data.message);
        }
    } catch (error) {
        console.error('Error al procesar el pago:', error);
        alert('Ocurrió un error al intentar completar el pago.');
    }
}

// Inicialización de eventos
document.addEventListener('DOMContentLoaded', function() {
    loadProducts(); // Cargar todos los productos al inicio

    // Eventos para pestañas de categoría
    document.querySelectorAll('.category-tab').forEach(tab => {
        tab.addEventListener('click', function() {
            document.querySelectorAll('.category-tab').forEach(t => t.classList.remove('active'));
            this.classList.add('active');
            loadProducts(this.dataset.category);
        });
    });

    // Asignar evento al botón Cancelar
    document.querySelector('.btn-cancel').addEventListener('click', cancelOrder);
    
    // Asignar evento al botón de cliente
    document.querySelector('.btn-client').addEventListener('click', showClientModal);

    // Asignar evento al botón de cambio de vista
    document.getElementById('toggleViewBtn').addEventListener('click', toggleInventoryView);

    // Asignar evento al botón de usuario
    document.getElementById('userBtn').addEventListener('click', function() {
        window.location.href = "/login";  // Descomenta esto cuando tengas la página de login en Django
    });

    // Asignar evento al botón de pago
    document.querySelector('.btn-pay').addEventListener('click', showPaymentModal);

    // Evento para la búsqueda de productos
    document.getElementById('productSearchInput').addEventListener('input', function() {
        const searchTerm = this.value.toLowerCase();
        const productCards = document.querySelectorAll('#productGrid .product-card');
        const inventoryRows = document.querySelectorAll('#inventoryTableBody tr');

        productCards.forEach(card => {
            const productName = card.querySelector('.product-name').textContent.toLowerCase();
            if (productName.includes(searchTerm)) {
                card.style.display = '';
            } else {
                card.style.display = 'none';
            }
        });

        inventoryRows.forEach(row => {
            const productName = row.querySelector('td:nth-child(1)').textContent.toLowerCase();
            if (productName.includes(searchTerm)) {
                row.style.display = '';
            } else {
                row.style.display = 'none';
            }
        });
    });

    // Evento para la búsqueda de clientes en el modal
    document.getElementById('clientSearchInput').addEventListener('input', function() {
        loadClients(this.value);
    });

    updateCartDisplay(); // Inicializar el display del carrito al cargar
});