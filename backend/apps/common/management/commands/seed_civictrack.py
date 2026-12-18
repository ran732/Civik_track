from django.core.management.base import BaseCommand
from apps.accounts.models import User
from apps.complaints.models import Category, Complaint
from apps.complaints.services import create_complaint
from apps.departments.models import Department


class Command(BaseCommand):
    help = 'Seed initial departments, categories, and sample accounts for local CivicTrack testing.'

    def handle(self, *args, **options):
        departments_spec = [
            ('Roads & Potholes', 'Roadway surfacing, potholes, and sidewalk repairs', 48),
            ('Sanitation & Waste', 'Garbage collection, illegal dumping, and bin overflow', 24),
            ('Street Lighting', 'Broken streetlights, dark junctions, and pole hazards', 36),
            ('Water & Drainage', 'Storm drains, clogged sewers, and pipe leaks', 24),
        ]
        departments = {}
        for name, desc, sla in departments_spec:
            dept, _ = Department.objects.get_or_create(
                name=name,
                defaults={'description': desc, 'default_sla_hours': sla},
            )
            departments[name] = dept

        categories_spec = [
            ('Pothole / Road Damage', 'Roads & Potholes', 'HIGH', 48),
            ('Garbage Overflow', 'Sanitation & Waste', 'MEDIUM', 24),
            ('Streetlight Outage', 'Street Lighting', 'HIGH', 36),
            ('Water Leak / Flooding', 'Water & Drainage', 'CRITICAL', 12),
        ]
        categories = {}
        for name, dept_name, prio, sla in categories_spec:
            cat, _ = Category.objects.get_or_create(
                name=name,
                defaults={
                    'default_department': departments[dept_name],
                    'default_priority': prio,
                    'sla_hours': sla,
                },
            )
            categories[name] = cat

        if not User.objects.filter(email='admin@civictrack.local').exists():
            User.objects.create_superuser(
                email='admin@civictrack.local',
                password='Password123!',
                full_name='Municipal Admin',
            )

        if not User.objects.filter(email='staff.roads@civictrack.local').exists():
            User.objects.create_user(
                email='staff.roads@civictrack.local',
                password='Password123!',
                full_name='Aarav Sharma (Roads)',
                role=User.Role.STAFF,
                department=departments['Roads & Potholes'],
            )

        if not User.objects.filter(email='staff.sanitation@civictrack.local').exists():
            User.objects.create_user(
                email='staff.sanitation@civictrack.local',
                password='Password123!',
                full_name='Priya Nair (Sanitation)',
                role=User.Role.STAFF,
                department=departments['Sanitation & Waste'],
            )

        citizen, created = User.objects.get_or_create(
            email='citizen@civictrack.local',
            defaults={
                'full_name': 'Rohan Verma',
                'role': User.Role.CITIZEN,
            },
        )
        if created:
            citizen.set_password('Password123!')
            citizen.save()

        if Complaint.objects.count() == 0:
            create_complaint(
                citizen=citizen,
                category=categories['Pothole / Road Damage'],
                title='Deep pothole near Central Market east gate',
                description='Water-filled pothole causing two-wheeler skids near the bus stop.',
                latitude='28.613939',
                longitude='77.209021',
                address_text='Central Market Road, East Gate',
                ward_or_zone='Ward 14',
            )
            create_complaint(
                citizen=citizen,
                category=categories['Streetlight Outage'],
                title='Three consecutive streetlights out on Park Avenue',
                description='Stretch between Gate 2 and the pedestrian crossing has been dark for 3 nights.',
                latitude='28.615200',
                longitude='77.211100',
                address_text='Park Avenue, Sector 4',
                ward_or_zone='Ward 14',
            )

        self.stdout.write(self.style.SUCCESS('CivicTrack seed data ready.'))
