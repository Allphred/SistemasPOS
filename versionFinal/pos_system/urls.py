# pos_system/urls.py

from django.contrib import admin
from django.urls import path, include

urlpatterns = [
    path('admin/', admin.site.urls),
    path('', include('pos.urls')), # Incluimos las URLs de nuestra app 'pos'
]