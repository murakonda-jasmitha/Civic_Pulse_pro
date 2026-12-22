from rest_framework import serializers
from .models import Notification


class NotificationSerializer(serializers.ModelSerializer):
    complaint_reference = serializers.CharField(
        source="complaint.reference_id",
        read_only=True,
    )

    class Meta:
        model = Notification
        fields = [
            "id",
            "complaint",
            "complaint_reference",
            "notification_type",
            "title",
            "message",
            "is_read",
            "read_at",
            "created_at",
        ]
        read_only_fields = ["id", "created_at", "read_at"]
