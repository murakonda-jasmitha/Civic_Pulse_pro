from django.db.backends.mysql.base import DatabaseWrapper as MySQLDatabaseWrapper
from django.db.backends.mysql.features import DatabaseFeatures as MySQLDatabaseFeatures
from django.db.backends.mysql.schema import DatabaseSchemaEditor as MySQLDatabaseSchemaEditor
from django.utils.functional import cached_property


class DatabaseFeatures(MySQLDatabaseFeatures):
    """TiDB Cloud Serverless identifies as 8.0.11-TiDB-v8.x; allow (8, 0) on Django 6.1+."""

    @cached_property
    def minimum_database_version(self):
        return (8, 0)

    has_select_for_update_of = False


class TiDBDatabaseSchemaEditor(MySQLDatabaseSchemaEditor):
    """
    TiDB does not allow combining `ADD COLUMN` with inline `UNIQUE` or `FOREIGN KEY`
    constraints in a single `ALTER TABLE` DDL statement.
    """

    sql_create_column_inline_fk = None

    def add_field(self, model, field):
        if getattr(field, "_unique", False) and not field.many_to_many:
            orig_unique = field._unique
            field._unique = False
            try:
                super().add_field(model, field)
            finally:
                field._unique = orig_unique
            self.deferred_sql.append(self._create_unique_sql(model, [field]))
        else:
            super().add_field(model, field)


class DatabaseWrapper(MySQLDatabaseWrapper):
    features_class = DatabaseFeatures
    SchemaEditorClass = TiDBDatabaseSchemaEditor
