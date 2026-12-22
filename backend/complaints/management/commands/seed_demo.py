from datetime import timedelta
from decimal import Decimal
from django.core.management.base import BaseCommand
from django.utils import timezone
from accounts.models import CustomUser
from complaints.models import (
    Complaint,
    ComplaintHistory,
    ComplaintVerification,
    SLAConfiguration,
)
from complaints.services.priority_engine import recalculate_and_save_priority
from complaints.services.sla_service import assign_sla_deadline
from departments.models import Department, IssueCategory
from notifications.models import Notification


class Command(BaseCommand):
    help = "Seed initial SLA policies, municipal departments, categories, and demonstration accounts."

    def handle(self, *args, **options):
        # 1. SLA Policies
        sla_defaults = [
            ("CRITICAL", 24, 70, 100),
            ("HIGH", 48, 75, 100),
            ("MEDIUM", 120, 80, 100),
            ("LOW", 168, 85, 100),
        ]
        for level, hours, warn, radius in sla_defaults:
            SLAConfiguration.objects.get_or_create(
                priority_level=level,
                defaults={
                    "resolution_hours": hours,
                    "warning_threshold_percent": warn,
                    "duplicate_radius_meters": radius,
                    "auto_escalate": True,
                },
            )

        # 2. Departments
        dept_specs = [
            ("Roads & Bridges", "ROADS", "Potholes, road cave-ins, pavements, and traffic dividers", "roads@civicpulse.gov.in"),
            ("Solid Waste Management", "WASTE", "Garbage collection, illegal dumping, and street sweeping", "waste@civicpulse.gov.in"),
            ("Stormwater & Drainage", "DRAIN", "Blocked drains, open manholes, and urban waterlogging", "drainage@civicpulse.gov.in"),
            ("Water Supply & Pipelines", "WATER", "Broken water mains, valve leaks, and contamination", "water@civicpulse.gov.in"),
            ("Street Lighting & Electrical", "LIGHT", "Non-functional streetlights, damaged poles, and exposed cables", "lighting@civicpulse.gov.in"),
            ("Public Works & Infrastructure", "INFRA", "Damaged bus shelters, park benches, and public railings", "infra@civicpulse.gov.in"),
        ]
        depts = {}
        for name, code, desc, email in dept_specs:
            dept, _ = Department.objects.get_or_create(
                code=code,
                defaults={"name": name, "description": desc, "contact_email": email},
            )
            depts[code] = dept

        # 3. Issue Categories
        cat_specs = [
            ("Potholes & Damaged Roads", "ROADS", 68, 65, "pothole,road,crater,asphalt,pavement,crack,tar", "construction"),
            ("Garbage Accumulation", "WASTE", 55, 45, "garbage,trash,waste,dump,litter,smell,bin,rubbish", "trash-2"),
            ("Drainage Blockage", "DRAIN", 65, 60, "drain,drainage,sewage,clogged,blocked,waterlogging,overflow", "waves"),
            ("Water Leakage", "WATER", 62, 50, "water,leak,leakage,pipe,pipeline,burst,tap,supply", "droplets"),
            ("Non-functional Streetlights", "LIGHT", 58, 70, "streetlight,light,lamp,dark,bulb,pole,flickering,outage", "lightbulb-off"),
            ("Open Manholes", "DRAIN", 90, 95, "manhole,open,missing cover,pit,hole,uncovered", "alert-triangle"),
            ("Damaged Public Infrastructure", "INFRA", 52, 50, "bench,shelter,railing,footpath,wall,park,signboard", "building-2"),
            ("Other Public Safety Issues", "INFRA", 70, 75, "wire,electric,sparking,hazard,tree,fallen,safety,danger", "shield-alert"),
        ]
        cats = {}
        for name, dept_code, sev, risk, kws, icon in cat_specs:
            cat, _ = IssueCategory.objects.get_or_create(
                name=name,
                defaults={
                    "department": depts[dept_code],
                    "base_severity": sev,
                    "base_safety_risk": risk,
                    "keywords": kws,
                    "icon_name": icon,
                },
            )
            cats[name] = cat

        # 4. Demo Accounts (passwords set securely via set_password)
        admin_user, created = CustomUser.objects.get_or_create(
            username="admin_civic",
            defaults={
                "email": "admin@civicpulse.gov.in",
                "first_name": "Ananya",
                "last_name": "Deshmukh",
                "role": CustomUser.Role.ADMIN,
                "designation": "Chief Civic Commissioner",
                "ward": "Central HQ",
                "is_staff": True,
                "is_superuser": True,
            },
        )
        if created:
            admin_user.set_password("CivicAdmin@2026")
            admin_user.save()

        auth_specs = [
            ("auth_roads", "roads.officer@civicpulse.gov.in", "Vikram", "Rao", depts["ROADS"], "Executive Engineer - Roads"),
            ("auth_drain", "drain.officer@civicpulse.gov.in", "Meera", "Nair", depts["DRAIN"], "Sanitation & Drainage Officer"),
            ("auth_light", "light.officer@civicpulse.gov.in", "Arjun", "Patel", depts["LIGHT"], "Electrical Grid Supervisor"),
        ]
        authorities = {}
        for uname, email, fn, ln, dept, desig in auth_specs:
            u, c = CustomUser.objects.get_or_create(
                username=uname,
                defaults={
                    "email": email,
                    "first_name": fn,
                    "last_name": ln,
                    "role": CustomUser.Role.AUTHORITY,
                    "department": dept,
                    "designation": desig,
                    "ward": "Ward 12",
                },
            )
            if c:
                u.set_password("CivicAuth@2026")
                u.save()
            authorities[uname] = u

        citizen_specs = [
            ("citizen_demo", "citizen@civicpulse.in", "Rohan", "Sharma", "Ward 12 - Indiranagar"),
            ("citizen_priya", "priya@civicpulse.in", "Priya", "Kulkarni", "Ward 07 - Shivajinagar"),
            ("citizen_kabir", "kabir@civicpulse.in", "Kabir", "Menon", "Ward 12 - Indiranagar"),
        ]
        citizens = {}
        for uname, email, fn, ln, ward in citizen_specs:
            u, c = CustomUser.objects.get_or_create(
                username=uname,
                defaults={
                    "email": email,
                    "first_name": fn,
                    "last_name": ln,
                    "role": CustomUser.Role.CITIZEN,
                    "ward": ward,
                    "phone": "+91-9876543210",
                },
            )
            if c:
                u.set_password("Citizen@2026")
                u.save()
            citizens[uname] = u

        # 5. Seed realistic complaints only if none exist yet
        if Complaint.objects.count() == 0:
            now = timezone.now()
            samples = [
                {
                    "ref": "CP-2026-00001",
                    "title": "Uncovered deep manhole outside City Public School gate",
                    "description": "An open manhole with missing cover right next to the pedestrian crossing outside City Public School. High risk for children and evening commuters.",
                    "cat": cats["Open Manholes"],
                    "citizen": citizens["citizen_demo"],
                    "auth": authorities["auth_drain"],
                    "lat": Decimal("12.971890"),
                    "lng": Decimal("77.641220"),
                    "address": "100 Feet Road, Near City Public School, Indiranagar",
                    "ward": "Ward 12 - Indiranagar",
                    "loc_type": "SCHOOL_HOSPITAL",
                    "sensitive": True,
                    "status": Complaint.Status.IN_PROGRESS,
                    "hours_ago": 30,
                },
                {
                    "ref": "CP-2026-00002",
                    "title": "Deep crater pothole causing bike skids on MG Arterial Junction",
                    "description": "Large collapsed asphalt pothole near the signal junction. Heavy traffic slows down abruptly and two-wheelers are swerving dangerously.",
                    "cat": cats["Potholes & Damaged Roads"],
                    "citizen": citizens["citizen_priya"],
                    "auth": authorities["auth_roads"],
                    "lat": Decimal("12.975420"),
                    "lng": Decimal("77.606810"),
                    "address": "MG Road Signal Junction, Shivajinagar",
                    "ward": "Ward 07 - Shivajinagar",
                    "loc_type": "MAIN_ROAD",
                    "sensitive": False,
                    "status": Complaint.Status.ASSIGNED,
                    "hours_ago": 52,
                },
                {
                    "ref": "CP-2026-00003",
                    "title": "Five consecutive streetlights out on 12th Main stretch",
                    "description": "Complete darkness along 12th Main residential avenue for 3 nights. Pedestrians and senior citizens face visibility hazards.",
                    "cat": cats["Non-functional Streetlights"],
                    "citizen": citizens["citizen_kabir"],
                    "auth": authorities["auth_light"],
                    "lat": Decimal("12.969850"),
                    "lng": Decimal("77.638900"),
                    "address": "12th Main Road, HAL 2nd Stage, Indiranagar",
                    "ward": "Ward 12 - Indiranagar",
                    "loc_type": "RESIDENTIAL",
                    "sensitive": False,
                    "status": Complaint.Status.RESOLVED_PENDING_CONFIRMATION,
                    "hours_ago": 60,
                    "res_desc": "Replaced faulty feeder relay box and restored LED luminaires on poles 14 through 18.",
                },
                {
                    "ref": "CP-2026-00004",
                    "title": "Overflowing garbage transfer point near Market Square",
                    "description": "Uncollected mixed municipal waste spilling onto the footpath near the vegetable market causing foul odor and stray animal crowding.",
                    "cat": cats["Garbage Accumulation"],
                    "citizen": citizens["citizen_demo"],
                    "auth": None,
                    "lat": Decimal("12.978100"),
                    "lng": Decimal("77.640100"),
                    "address": "Market Square Cross, Indiranagar",
                    "ward": "Ward 12 - Indiranagar",
                    "loc_type": "COMMERCIAL",
                    "sensitive": False,
                    "status": Complaint.Status.REPORTED,
                    "hours_ago": 14,
                },
                {
                    "ref": "CP-2026-00005",
                    "title": "Potable water pipeline valve leakage on 4th Cross",
                    "description": "Continuous clean water leakage from underground supply valve flooding the street gutter since morning.",
                    "cat": cats["Water Leakage"],
                    "citizen": citizens["citizen_priya"],
                    "auth": None,
                    "lat": Decimal("12.981200"),
                    "lng": Decimal("77.599400"),
                    "address": "4th Cross, Cunningham Road, Shivajinagar",
                    "ward": "Ward 07 - Shivajinagar",
                    "loc_type": "RESIDENTIAL",
                    "sensitive": False,
                    "status": Complaint.Status.CLOSED,
                    "hours_ago": 110,
                    "res_desc": "Sealed leaking gate valve flange and pressure-tested main supply line.",
                },
                {
                    "ref": "CP-2026-00006",
                    "title": "Blocked stormwater drain causing ankle-deep waterlogging",
                    "description": "Silt and plastic debris have clogged the stormwater culvert near General Hospital Gate 2.",
                    "cat": cats["Drainage Blockage"],
                    "citizen": citizens["citizen_kabir"],
                    "auth": authorities["auth_drain"],
                    "lat": Decimal("12.968200"),
                    "lng": Decimal("77.614500"),
                    "address": "General Hospital Gate 2, Richmond Town",
                    "ward": "Ward 03 - Richmond",
                    "loc_type": "SCHOOL_HOSPITAL",
                    "sensitive": True,
                    "status": Complaint.Status.UNDER_REVIEW,
                    "hours_ago": 36,
                },
            ]

            for s in samples:
                comp = Complaint.objects.create(
                    reference_id=s["ref"],
                    title=s["title"],
                    description=s["description"],
                    citizen=s["citizen"],
                    category=s["cat"],
                    department=s["cat"].department,
                    assigned_authority=s["auth"],
                    latitude=s["lat"],
                    longitude=s["lng"],
                    address=s["address"],
                    ward=s["ward"],
                    location_type=s["loc_type"],
                    near_sensitive_zone=s["sensitive"],
                    status=s["status"],
                    ai_summary=s["title"],
                    ai_analysis_source="RULE_ENGINE",
                    resolution_description=s.get("res_desc", ""),
                )
                created_time = now - timedelta(hours=s["hours_ago"])
                Complaint.objects.filter(pk=comp.pk).update(created_at=created_time)
                comp.refresh_from_db()

                if s["status"] == Complaint.Status.RESOLVED_PENDING_CONFIRMATION:
                    comp.resolved_at = now - timedelta(hours=4)
                elif s["status"] == Complaint.Status.CLOSED:
                    comp.resolved_at = now - timedelta(hours=36)
                    comp.closed_at = now - timedelta(hours=12)
                    comp.citizen_verification_status = Complaint.VerificationStatus.CONFIRMED
                    comp.citizen_feedback = "Verified on site, pipeline leak has stopped completely."

                recalculate_and_save_priority(comp)
                assign_sla_deadline(comp)
                comp.save()

                ComplaintHistory.objects.create(
                    complaint=comp,
                    changed_by=s["citizen"],
                    previous_status="",
                    new_status=Complaint.Status.REPORTED,
                    action_type="CREATED",
                    note="Initial civic issue report submitted.",
                )

            # Add sample community verifications
            first_comp = Complaint.objects.get(reference_id="CP-2026-00001")
            ComplaintVerification.objects.create(
                complaint=first_comp,
                citizen=citizens["citizen_priya"],
                verification_type=ComplaintVerification.VerificationType.CONFIRMED,
                comment="Observed this open manhole during morning school drop-off.",
            )
            ComplaintVerification.objects.create(
                complaint=first_comp,
                citizen=citizens["citizen_kabir"],
                verification_type=ComplaintVerification.VerificationType.WORSENED,
                comment="Barricade tape fell down after rain; needs urgent cover replacement.",
            )
            recalculate_and_save_priority(first_comp)
            first_comp.save()

            Notification.objects.create(
                recipient=citizens["citizen_kabir"],
                complaint=Complaint.objects.get(reference_id="CP-2026-00003"),
                notification_type=Notification.NotificationType.RESOLUTION_PENDING,
                title="Resolution Ready for Confirmation: CP-2026-00003",
                message="Electrical Grid Supervisor marked the 12th Main streetlights issue as resolved. Please confirm.",
            )

        self.stdout.write(self.style.SUCCESS("CivicPulse 2.0 seed completed successfully."))
