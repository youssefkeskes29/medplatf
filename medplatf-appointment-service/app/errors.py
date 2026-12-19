class ApiError(Exception):
    """An error with a status code and a message that is safe to show to the caller."""

    def __init__(self, status, message):
        super().__init__(message)
        self.status = status
        self.message = message
