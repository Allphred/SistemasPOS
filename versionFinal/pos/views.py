from django.shortcuts import render
from django.http import JsonResponse
from .models import Producto, Cliente, Categoria, Orden, DetalleOrden
from django.views.decorators.csrf import csrf_exempt
import json
from django.db import transaction
from django.db.models import Q
from django.contrib.auth import authenticate, login
from django.shortcuts import render, redirect
from django.contrib.auth.decorators import login_required
from .models import Producto, Orden, DetalleOrden
from django.shortcuts import render, get_object_or_404


@login_required
def pos_view(request):
    productos = Producto.objects.all().order_by('nombre')
    categorias = Categoria.objects.all().order_by('nombre')
    clientes = Cliente.objects.all().order_by('nombre')
    context = {
        'productos': productos,
        'clientes': clientes,
        'categorias': categorias,
    }
    return render(request, 'pos/pos_page.html', context)

@csrf_exempt
def get_products_by_category(request):
    if request.method == 'GET':
        category_name = request.GET.get('category', 'Todos')
        if category_name == 'Todos':
            productos = Producto.objects.all().values('id', 'nombre', 'precio', 'stock', 'imagen_url')
        else:
            productos = Producto.objects.filter(categoria__nombre=category_name).values('id', 'nombre', 'precio', 'stock', 'imagen_url')
        return JsonResponse(list(productos), safe=False)
    return JsonResponse({'error': 'Método no permitido'}, status=405)

@csrf_exempt
def process_order(request):
    if request.method == 'POST':
        try:
            data = json.loads(request.body)
            cart_items = data.get('cart', [])
            client_data = data.get('client')
            total = data.get('total')
            
            if not cart_items:
                return JsonResponse({'status': 'error', 'message': 'El carrito está vacío.'}, status=400)

            with transaction.atomic():
                cliente_obj = None
                if client_data and client_data.get('id'):
                    try:
                        cliente_obj = Cliente.objects.get(id=client_data['id'])
                    except Cliente.DoesNotExist:
                        pass
                else:
                    # Si no hay cliente, asigna el cliente "Cliente general"
                    try:
                        cliente_obj = Cliente.objects.get(nombre="Cliente", apellidos="general")
                    except Cliente.DoesNotExist:
                        cliente_obj = None  # Si no existe, lo deja vacío

                orden = Orden.objects.create(
                    total=total,
                    cliente=cliente_obj,
                )

                for item in cart_items:
                    product_id = item.get('id')
                    quantity = item.get('quantity')
                    
                    try:
                        producto = Producto.objects.get(id=product_id)
                        if producto.stock < quantity:
                            raise ValueError(f"No hay suficiente stock para {producto.nombre}. Disponible: {producto.stock}, Solicitado: {quantity}")
                        
                        DetalleOrden.objects.create(
                            orden=orden,
                            producto=producto,
                            cantidad=quantity,
                            precio_unitario=item.get('price')
                        )
                        producto.stock -= quantity
                        producto.save()
                    except Producto.DoesNotExist:
                        return JsonResponse({'status': 'error', 'message': f'Producto con ID {product_id} no encontrado.'}, status=404)
                    except ValueError as e:
                        transaction.set_rollback(True) 
                        return JsonResponse({'status': 'error', 'message': str(e)}, status=400)

            return JsonResponse({'status': 'success', 'message': 'Orden completada exitosamente', 'order_id': orden.id})

        except json.JSONDecodeError:
            return JsonResponse({'status': 'error', 'message': 'Invalid JSON'}, status=400)
        except Exception as e:
            return JsonResponse({'status': 'error', 'message': str(e)}, status=500)
    return JsonResponse({'error': 'Método no permitido'}, status=405)

@csrf_exempt
def add_new_client(request):
    if request.method == 'POST':
        try:
            data = json.loads(request.body)
            nombre = data.get('nombre')
            apellidos = data.get('apellidos')
            email = data.get('email', '')
            telefono = data.get('telefono', '')

            if not nombre or not apellidos:
                return JsonResponse({'status': 'error', 'message': 'Nombre y apellidos son obligatorios'}, status=400)

            cliente = Cliente.objects.create(
                nombre=nombre,
                apellidos=apellidos,
                email=email,
                telefono=telefono
            )
            return JsonResponse({
                'status': 'success',
                'message': 'Cliente agregado exitosamente',
                'client': {
                    'id': cliente.id,
                    'name': f"{cliente.nombre} {cliente.apellidos}",
                    'email': cliente.email,
                    'phone': cliente.telefono
                }
            })
        except json.JSONDecodeError:
            return JsonResponse({'status': 'error', 'message': 'Invalid JSON'}, status=400)
        except Exception as e:
            return JsonResponse({'status': 'error', 'message': str(e)}, status=500)
    return JsonResponse({'error': 'Método no permitido'}, status=405)

@csrf_exempt
def get_clients(request):
    if request.method == 'GET':
        clientes = Cliente.objects.all().values('id', 'nombre', 'apellidos')
        clientes_list = [{'id': c['id'], 'name': f"{c['nombre']} {c['apellidos']}"} for c in clientes]
        return JsonResponse(clientes_list, safe=False)
    return JsonResponse({'error': 'Método no permitido'}, status=405)



@login_required
def admin_page(request):
    pedidos = Orden.objects.prefetch_related('detalles', 'cliente').all().order_by('-fecha_orden')
    productos = Producto.objects.select_related('categoria').all().order_by('nombre')

    ventas = []
    detalles = DetalleOrden.objects.select_related('producto').all()
    ventas_dict = {}
    for detalle in detalles:
        pid = detalle.producto.id
        if pid not in ventas_dict:
            ventas_dict[pid] = {
                'producto': detalle.producto,
                'cantidad_vendida': 0,
                'total': 0,
                'fecha': detalle.fecha  # <-- Guarda la fecha del primer detalle
            }
        ventas_dict[pid]['cantidad_vendida'] += detalle.cantidad
        ventas_dict[pid]['total'] += detalle.cantidad * float(detalle.precio_unitario)
    ventas = list(ventas_dict.values())

    context = {
        'pedidos': pedidos,
        'productos': productos,
        'ventas': ventas,
    }
    return render(request, 'pos/admin_page.html', context)


def custom_login(request):
    error = None
    if request.method == 'POST':
        username = request.POST['username']
        password = request.POST['password']
        user = authenticate(request, username=username, password=password)
        if user is not None:
            login(request, user)
            # Redirige según el tipo de usuario
            if user.is_staff or user.is_superuser:
                return redirect('admin_page')
            else:
                return redirect('pos_view')  # Esto ahora será /pos/
        else:
            error = "Usuario o contraseña incorrectos."
    return render(request, 'pos/login.html', {'error': error})



@login_required
def view_invoice_html(request, order_id):
    orden = get_object_or_404(Orden, id=order_id)
    detalles = orden.detalles.all()
    context = {
        'orden': orden,
        'detalles': detalles,
        'total': orden.total,
        'cliente': orden.cliente,
        'fecha': orden.fecha_orden,
        'es_cotizacion': False
    }
    return render(request, 'pos/invoice_template.html', context)