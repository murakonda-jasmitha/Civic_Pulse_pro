import pymysql

# Configure PyMySQL as MySQLdb drop-in for Django ORM compatibility
pymysql.version_info = (2, 2, 7, "final", 0)
pymysql.install_as_MySQLdb()
