from django.urls import path
from . import views

urlpatterns = [

    path('', views.custom_login, name='custom_login'),  # <-- Login como página principal
    path('login/', views.custom_login, name='custom_login'),
    path('pos/', views.pos_view, name='pos_view'),      # <-- POS en /pos/
    path('admin-page/', views.admin_page, name='admin_page'),

    path('api/products/', views.get_products_by_category, name='get_products'), # API para obtener productos
    path('api/process_order/', views.process_order, name='process_order'), # API para procesar órdenes
    path('api/add_client/', views.add_new_client, name='add_new_client'), # API para añadir clientes
    path('api/clients/', views.get_clients, name='get_clients'), # API para obtener clientes
    path('factura/<int:order_id>/', views.view_invoice_html, name='view_invoice_html'),
]