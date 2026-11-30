import os
import math
import time
from datetime import datetime
from flask import Flask, jsonify, request, render_template
import pymysql

app = Flask(__name__, template_folder="app/templates", static_folder="app/static")

# Configurações do Banco de Dados obtidas do ambiente (Docker)
DB_HOST = os.environ.get('DB_HOST', 'localhost')
DB_USER = os.environ.get('DB_USER', 'root')
DB_PASSWORD = os.environ.get('DB_PASSWORD', 'rootpassword')
DB_NAME = os.environ.get('DB_NAME', 'parking_db')

def get_db_connection():
    """Estabelece conexão com o banco de dados MySQL com tentativas de reconexão."""
    retries = 10
    while retries > 0:
        try:
            conn = pymysql.connect(
                host=DB_HOST,
                user=DB_USER,
                password=DB_PASSWORD,
                database=DB_NAME,
                cursorclass=pymysql.cursors.DictCursor
            )
            return conn
        except pymysql.MySQLError as e:
            print(f"Aguardando banco de dados... Erro: {e}. Tentando novamente em 3 segundos...")
            retries -= 1
            time.sleep(3)
    raise Exception("Erro crítico: Não foi possível conectar ao MySQL.")

def calculate_parking_fee(entry_time, exit_time, vehicle_type):
    """
    Calcula o valor do estacionamento.
    Carro: R$ 10,00 por hora
    Moto: R$ 5,00 por hora
    Tolerância de 15 minutos (grátis)
    Qualquer fração de hora após a tolerância é cobrada como hora cheia (arredondado para cima)
    """
    duration_seconds = (exit_time - entry_time).total_seconds()
    duration_minutes = duration_seconds / 60.0
    
    # Tolerância de 15 minutos
    if duration_minutes <= 15:
        return 0.00
    
    # Arredonda para cima as horas (ex: 1h e 5min viram 2 horas)
    hours = math.ceil(duration_minutes / 60.0)
    
    rate = 10.00
    if vehicle_type.lower() in ['motorcycle', 'moto', 'motocicleta']:
        rate = 5.00
        
    return float(hours * rate)

# Rota para renderizar a página principal (HTML)
@app.route("/")
def index():
    return render_template("index.html")

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000)

# API: Gerar um novo ticket (Entrada do veículo)
@app.route('/api/tickets', methods=['POST'])
def create_ticket():
    data = request.json
    plate = data.get('plate', '').strip().upper()
    vehicle_type = data.get('vehicle_type', 'car').strip().lower()
    
    if not plate:
        return jsonify({'error': 'A placa do veículo é obrigatória.'}), 400
        
    # Define a hora de entrada atual
    entry_time = datetime.now()
    
    conn = get_db_connection()
    try:
        with conn.cursor() as cursor:
            # Verifica se já existe um ticket ativo para esta placa
            sql_check = "SELECT id FROM tickets WHERE plate = %s AND status = 'ACTIVE'"
            cursor.execute(sql_check, (plate,))
            if cursor.fetchone():
                return jsonify({'error': f'Já existe um veículo com a placa {plate} ativo no estacionamento.'}), 400

            # Insere o novo ticket
            sql_insert = """
                INSERT INTO tickets (plate, vehicle_type, entry_time, status)
                VALUES (%s, %s, %s, 'ACTIVE')
            """
            cursor.execute(sql_insert, (plate, vehicle_type, entry_time))
            conn.commit()
            
            # Obtém o ID gerado
            ticket_id = cursor.lastrowid
            
            return jsonify({
                'message': 'Ticket de entrada gerado com sucesso!',
                'ticket': {
                    'id': ticket_id,
                    'plate': plate,
                    'vehicle_type': vehicle_type,
                    'entry_time': entry_time.strftime('%Y-%m-%d %H:%M:%S'),
                    'status': 'ACTIVE'
                }
            }), 201
    except Exception as e:
        return jsonify({'error': str(e)}), 500
    finally:
        conn.close()

# API: Listar veículos ativos (estacionados)
@app.route('/api/tickets/active', methods=['GET'])
def get_active_tickets():
    conn = get_db_connection()
    try:
        with conn.cursor() as cursor:
            sql = "SELECT id, plate, vehicle_type, entry_time, status FROM tickets WHERE status = 'ACTIVE' ORDER BY entry_time DESC"
            cursor.execute(sql)
            tickets = cursor.fetchall()
            
            # Formata as datas para string
            for ticket in tickets:
                ticket['entry_time'] = ticket['entry_time'].strftime('%Y-%m-%d %H:%M:%S')
                
            return jsonify(tickets)
    except Exception as e:
        return jsonify({'error': str(e)}), 500
    finally:
        conn.close()

# API: Calcular cobrança atual (Simulação de checkout)
@app.route('/api/tickets/<int:ticket_id>/checkout', methods=['POST'])
def checkout_ticket(ticket_id):
    conn = get_db_connection()
    try:
        with conn.cursor() as cursor:
            sql = "SELECT id, plate, vehicle_type, entry_time, status FROM tickets WHERE id = %s"
            cursor.execute(sql, (ticket_id,))
            ticket = cursor.fetchone()
            
            if not ticket:
                return jsonify({'error': 'Ticket não encontrado.'}), 404
                
            if ticket['status'] != 'ACTIVE':
                return jsonify({'error': 'Este ticket já foi finalizado e pago.'}), 400
                
            # Calcula o valor atual
            exit_time = datetime.now()
            fee = calculate_parking_fee(ticket['entry_time'], exit_time, ticket['vehicle_type'])
            
            duration_seconds = (exit_time - ticket['entry_time']).total_seconds()
            duration_str = f"{int(duration_seconds // 3600)}h {int((duration_seconds % 3600) // 60)}min"
            
            return jsonify({
                'ticket_id': ticket['id'],
                'plate': ticket['plate'],
                'vehicle_type': ticket['vehicle_type'],
                'entry_time': ticket['entry_time'].strftime('%Y-%m-%d %H:%M:%S'),
                'exit_time': exit_time.strftime('%Y-%m-%d %H:%M:%S'),
                'duration': duration_str,
                'fee': fee
            })
    except Exception as e:
        return jsonify({'error': str(e)}), 500
    finally:
        conn.close()

# API: Confirmar pagamento e saída do veículo
@app.route('/api/tickets/<int:ticket_id>/pay', methods=['POST'])
def pay_ticket(ticket_id):
    conn = get_db_connection()
    try:
        with conn.cursor() as cursor:
            sql = "SELECT id, plate, vehicle_type, entry_time, status FROM tickets WHERE id = %s"
            cursor.execute(sql, (ticket_id,))
            ticket = cursor.fetchone()
            
            if not ticket:
                return jsonify({'error': 'Ticket não encontrado.'}), 404
                
            if ticket['status'] != 'ACTIVE':
                return jsonify({'error': 'Este ticket já está pago.'}), 400
                
            # Define hora de saída e calcula o valor
            exit_time = datetime.now()
            fee = calculate_parking_fee(ticket['entry_time'], exit_time, ticket['vehicle_type'])
            
            # Atualiza o ticket no banco
            sql_update = """
                UPDATE tickets 
                SET exit_time = %s, fee = %s, status = 'PAID' 
                WHERE id = %s
            """
            cursor.execute(sql_update, (exit_time, fee, ticket_id))
            conn.commit()
            
            duration_seconds = (exit_time - ticket['entry_time']).total_seconds()
            duration_str = f"{int(duration_seconds // 3600)}h {int((duration_seconds % 3600) // 60)}min"
            
            return jsonify({
                'message': 'Pagamento efetuado e saída liberada!',
                'receipt': {
                    'ticket_id': ticket_id,
                    'plate': ticket['plate'],
                    'vehicle_type': ticket['vehicle_type'],
                    'entry_time': ticket['entry_time'].strftime('%Y-%m-%d %H:%M:%S'),
                    'exit_time': exit_time.strftime('%Y-%m-%d %H:%M:%S'),
                    'duration': duration_str,
                    'fee': fee,
                    'status': 'PAID'
                }
            })
    except Exception as e:
        return jsonify({'error': str(e)}), 500
    finally:
        conn.close()

# API: Histórico de tickets finalizados
@app.route('/api/tickets/history', methods=['GET'])
def get_history():
    conn = get_db_connection()
    try:
        with conn.cursor() as cursor:
            sql = """
                SELECT id, plate, vehicle_type, entry_time, exit_time, fee, status 
                FROM tickets 
                WHERE status = 'PAID' 
                ORDER BY exit_time DESC 
                LIMIT 50
            """
            cursor.execute(sql)
            tickets = cursor.fetchall()
            
            # Formata as datas
            for ticket in tickets:
                ticket['entry_time'] = ticket['entry_time'].strftime('%Y-%m-%d %H:%M:%S')
                if ticket['exit_time']:
                    ticket['exit_time'] = ticket['exit_time'].strftime('%Y-%m-%d %H:%M:%S')
                # Converte Decimal para float para poder serializar em JSON
                if ticket['fee'] is not None:
                    ticket['fee'] = float(ticket['fee'])
                
            return jsonify(tickets)
    except Exception as e:
        return jsonify({'error': str(e)}), 500
    finally:
        conn.close()

# API: Estatísticas gerais do estacionamento
@app.route('/api/stats', methods=['GET'])
def get_stats():
    conn = get_db_connection()
    try:
        with conn.cursor() as cursor:
            # Vagas ocupadas atualmente
            cursor.execute("SELECT COUNT(*) as active_count FROM tickets WHERE status = 'ACTIVE'")
            active_count = cursor.fetchone()['active_count']
            
            # Faturamento acumulado total
            cursor.execute("SELECT SUM(fee) as total_revenue FROM tickets WHERE status = 'PAID'")
            result = cursor.fetchone()
            total_revenue = float(result['total_revenue']) if result['total_revenue'] is not None else 0.0
            
            # Veículos atendidos hoje
            cursor.execute("SELECT COUNT(*) as history_count FROM tickets WHERE status = 'PAID'")
            history_count = cursor.fetchone()['history_count']
            
            return jsonify({
                'active_vehicles': active_count,
                'total_revenue': total_revenue,
                'completed_tickets': history_count
            })
    except Exception as e:
        return jsonify({'error': str(e)}), 500
    finally:
        conn.close()

if __name__ == '__main__':
    # Rodando em todas as interfaces expostas na porta 5000
    app.run(host='0.0.0.0', port=5000, debug=True)
