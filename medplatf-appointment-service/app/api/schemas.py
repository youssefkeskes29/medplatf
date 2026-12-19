from marshmallow import Schema , fields , validate

class AppointmentCreateSchema(Schema):
    doctor_id=fields.Integer(required=True , validate=validate.Range(min=1))
    patient_id=fields.Integer(required=True , validate=validate.Range(min=1))
    appointment_datetime= fields.DateTime(required=True)
    notes= fields.String(required=False, validate=validate.Length(max=1000))
    appointment_type = fields.String(
        load_default="CONSULTATION",
        validate=validate.OneOf(["CONSULTATION", "FOLLOW_UP", "CHECK_UP", "VACCINATION"]),
    )

class AppointmentUpdateStatusSchema(Schema):
    status= fields.String(required=True , validate=validate.OneOf(["SCHEDULED","COMPLETED","CANCELLED"])
                          )


class AppointmentRescheduleSchema(Schema):
    appointment_datetime = fields.DateTime(required=True)


class AppointmentDoctorNotesSchema(Schema):
    doctor_notes = fields.String(required=True, validate=validate.Length(max=2000))


class AvailabilityQuerySchema(Schema):
    doctor_id = fields.Integer(required=True, validate=validate.Range(min=1))
    # from and to are query parameter names, so the keys stay as they are.
    from_ = fields.DateTime(required=True, data_key="from", attribute="from")
    to = fields.DateTime(required=True)
