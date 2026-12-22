from rest_framework.views import exception_handler
from rest_framework.response import Response
from rest_framework import status
import logging

logger = logging.getLogger(__name__)


def custom_exception_handler(exc, context):
    response = exception_handler(exc, context)
    if response is not None:
        detail = response.data
        message = "Request failed."
        if isinstance(detail, dict) and "detail" in detail:
            message = str(detail["detail"])
        elif isinstance(detail, dict):
            first_key = next(iter(detail), None)
            if first_key:
                val = detail[first_key]
                message = f"{first_key}: {val[0] if isinstance(val, list) else val}"
        elif isinstance(detail, list) and detail:
            message = str(detail[0])

        return Response(
            {
                "error": True,
                "message": message,
                "details": detail,
                "status_code": response.status_code,
            },
            status=response.status_code,
        )

    logger.exception("Unhandled server exception", exc_info=exc)
    return Response(
        {
            "error": True,
            "message": "An unexpected internal server error occurred.",
            "status_code": status.HTTP_500_INTERNAL_SERVER_ERROR,
        },
        status=status.HTTP_500_INTERNAL_SERVER_ERROR,
    )
