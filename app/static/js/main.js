/**
 * ParkFlow - Lógica do Frontend (HTML/JS)
 * Coordena as requisições AJAX para a API do Flask e atualiza o DOM dinamicamente.
 */

document.addEventListener('DOMContentLoaded', () => {
    // Inicializações
    updateDateTime();
    setInterval(updateDateTime, 1000);
    
    loadDashboardData();

    // Elementos do DOM
    const entryForm = document.getElementById('entry-form');
    const inputPlate = document.getElementById('input-plate');
    const btnSearchCheckout = document.getElementById('btn-search-checkout');
    const searchCheckoutPlateInput = document.getElementById('search-checkout-plate');
    
    const checkoutDetailsContainer = document.getElementById('checkout-details-container');
    const checkoutPlaceholder = document.getElementById('checkout-placeholder');
    const btnConfirmPayment = document.getElementById('btn-confirm-payment');
    
    const filterActiveInput = document.getElementById('filter-active-list');
    
    // Modal do Ticket
    const ticketModal = document.getElementById('ticket-modal');
    const btnCloseModal = document.getElementById('btn-close-modal');

    // --- EVENT LISTENERS ---

    // 1. Enviar Formulário de Entrada (Gerar Ticket)
    entryForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const plate = inputPlate.value.trim();
        const vehicleType = document.querySelector('input[name="vehicle_type"]:checked').value;
        
        try {
            const response = await fetch('/api/tickets', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ plate, vehicle_type: vehicleType })
            });
            
            const data = await response.json();
            
            if (!response.ok) {
                alert(data.error || 'Erro ao registrar entrada.');
                return;
            }
            
            // Sucesso! Limpa o campo do formulário
            inputPlate.value = '';
            
            // Abre o modal de impressão com os dados do ticket
            showTicketModal(data.ticket);
            
            // Recarrega os dados da tela
            loadDashboardData();
            
        } catch (err) {
            console.error('Erro na entrada:', err);
            alert('Falha na conexão com o servidor.');
        }
    });

    // 2. Buscar veículo para Saída / Checkout (via campo de pesquisa)
    btnSearchCheckout.addEventListener('click', () => {
        const plate = searchCheckoutPlateInput.value.trim().toUpperCase();
        if (!plate) {
            alert('Digite uma placa para buscar.');
            return;
        }
        searchAndSelectTicketByPlate(plate);
    });

    searchCheckoutPlateInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            const plate = searchCheckoutPlateInput.value.trim().toUpperCase();
            if (plate) searchAndSelectTicketByPlate(plate);
        }
    });

    // 3. Confirmar Saída e Pagamento
    btnConfirmPayment.addEventListener('click', async () => {
        const ticketId = document.getElementById('checkout-ticket-id').value;
        if (!ticketId) return;
        
        try {
            const response = await fetch(`/api/tickets/${ticketId}/pay`, {
                method: 'POST'
            });
            const data = await response.json();
            
            if (!response.ok) {
                alert(data.error || 'Erro ao processar pagamento.');
                return;
            }
            
            alert(data.message);
            
            // Limpa o painel de checkout
            resetCheckoutPanel();
            searchCheckoutPlateInput.value = '';
            
            // Recarrega todos os dados
            loadDashboardData();
            
        } catch (err) {
            console.error('Erro ao pagar:', err);
            alert('Falha de conexão com o servidor.');
        }
    });

    // 4. Filtrar lista de ativos em tempo real
    filterActiveInput.addEventListener('input', (e) => {
        const query = e.target.value.toLowerCase().trim();
        filterActiveTable(query);
    });

    // 5. Fechar Modal de Ticket
    btnCloseModal.addEventListener('click', () => {
        ticketModal.classList.add('hidden');
    });

    // Fechar modal ao clicar fora dele
    ticketModal.addEventListener('click', (e) => {
        if (e.target === ticketModal) {
            ticketModal.classList.add('hidden');
        }
    });
});

/**
 * Atualiza o indicador de Data e Hora no Top Header
 */
function updateDateTime() {
    const el = document.getElementById('header-datetime');
    if (!el) return;
    
    const now = new Date();
    const options = { 
        weekday: 'long', 
        year: 'numeric', 
        month: 'long', 
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
    };
    
    // Formata em português do Brasil
    el.innerHTML = `<i class="fa-solid fa-clock"></i> ${now.toLocaleDateString('pt-BR', options)}`;
}

/**
 * Carrega todas as informações dinâmicas do Dashboard
 */
async function loadDashboardData() {
    try {
        // Dispara requisições paralelas para otimização
        const [statsRes, activeRes, historyRes] = await Promise.all([
            fetch('/api/stats'),
            fetch('/api/tickets/active'),
            fetch('/api/tickets/history')
        ]);
        
        const stats = await statsRes.json();
        const activeTickets = await activeRes.json();
        const historyTickets = await historyRes.json();
        
        // 1. Atualiza KPIs
        document.getElementById('val-active').innerText = stats.active_vehicles;
        document.getElementById('val-revenue').innerText = new Intl.NumberFormat('pt-BR', {
            style: 'currency',
            currency: 'BRL'
        }).format(stats.total_revenue);
        document.getElementById('val-completed').innerText = stats.completed_tickets;
        
        // Atualiza badge lateral
        document.getElementById('active-count-badge').innerText = `${stats.active_vehicles} ativos`;

        // 2. Renderiza lista de ativos
        renderActiveTable(activeTickets);

        // 3. Renderiza tabela do histórico
        renderHistoryTable(historyTickets);

    } catch (err) {
        console.error('Erro ao carregar dados do Dashboard:', err);
    }
}

/**
 * Renderiza a tabela de Veículos Estacionados (Ativos)
 */
function renderActiveTable(tickets) {
    const tbody = document.getElementById('active-list-body');
    const emptyState = document.getElementById('active-list-empty');
    
    tbody.innerHTML = '';
    
    if (tickets.length === 0) {
        emptyState.classList.remove('hidden');
        return;
    }
    
    emptyState.classList.add('hidden');
    
    tickets.forEach(ticket => {
        const tr = document.createElement('tr');
        tr.setAttribute('data-plate', ticket.plate.toLowerCase());
        
        // Badge do tipo de veículo
        const typeLabel = ticket.vehicle_type === 'car' ? 'Carro' : 'Moto';
        const typeBadgeClass = ticket.vehicle_type === 'car' ? 'car' : 'motorcycle';
        
        // Formatação simples da data de entrada
        const entryTime = new Date(ticket.entry_time);
        const formattedTime = entryTime.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) + 
                              ' (' + entryTime.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) + ')';

        tr.innerHTML = `
            <td class="font-bold">${ticket.plate}</td>
            <td><span class="table-badge ${typeBadgeClass}">${typeLabel}</span></td>
            <td>${formattedTime}</td>
            <td>
                <button class="btn btn-secondary btn-small" onclick="loadCheckoutTicket(${ticket.id})">
                    <i class="fa-solid fa-calculator"></i> Cobrar
                </button>
            </td>
        `;
        
        tbody.appendChild(tr);
    });
}

/**
 * Renderiza a tabela de Histórico Recente de Saídas
 */
function renderHistoryTable(tickets) {
    const tbody = document.getElementById('history-list-body');
    const emptyState = document.getElementById('history-empty');
    
    tbody.innerHTML = '';
    
    if (tickets.length === 0) {
        emptyState.classList.remove('hidden');
        return;
    }
    
    emptyState.classList.add('hidden');
    
    tickets.forEach(ticket => {
        const tr = document.createElement('tr');
        
        const typeLabel = ticket.vehicle_type === 'car' ? 'Carro' : 'Moto';
        
        const entryTime = new Date(ticket.entry_time).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
        const exitTime = new Date(ticket.exit_time).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
        
        const formattedFee = new Intl.NumberFormat('pt-BR', {
            style: 'currency',
            currency: 'BRL'
        }).format(ticket.fee);

        tr.innerHTML = `
            <td>#${String(ticket.id).padStart(4, '0')}</td>
            <td class="font-bold">${ticket.plate}</td>
            <td>${typeLabel}</td>
            <td>${entryTime}</td>
            <td>${exitTime}</td>
            <td class="font-bold text-green">${formattedFee}</td>
            <td><span class="table-badge status-paid">Pago</span></td>
        `;
        
        tbody.appendChild(tr);
    });
}

/**
 * Carrega informações do checkout de um veículo selecionado (Simulação de Cobrança)
 */
async function loadCheckoutTicket(ticketId) {
    try {
        const response = await fetch(`/api/tickets/${ticketId}/checkout`, {
            method: 'POST'
        });
        const data = await response.json();
        
        if (!response.ok) {
            alert(data.error || 'Erro ao carregar checkout.');
            return;
        }
        
        // Exibe no painel de cobrança
        document.getElementById('checkout-ticket-id').value = data.ticket_id;
        document.getElementById('checkout-val-plate').innerText = data.plate;
        document.getElementById('checkout-val-type').innerText = data.vehicle_type === 'car' ? 'Carro' : 'Moto';
        
        const entryTimeStr = new Date(data.entry_time).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
        document.getElementById('checkout-val-entry').innerText = entryTimeStr;
        document.getElementById('checkout-val-duration').innerText = data.duration;
        
        const formattedFee = new Intl.NumberFormat('pt-BR', {
            style: 'currency',
            currency: 'BRL'
        }).format(data.fee);
        document.getElementById('checkout-val-fee').innerText = formattedFee;
        
        // Exibe a tela de cobrança e esconde o placeholder informativo
        checkoutDetailsContainer.classList.remove('hidden');
        checkoutPlaceholder.classList.add('hidden');
        
        // Rola até o painel se estiver em visualização mobile
        if (window.innerWidth <= 1024) {
            checkoutDetailsContainer.scrollIntoView({ behavior: 'smooth' });
        }
        
    } catch (err) {
        console.error('Erro no checkout:', err);
    }
}

/**
 * Busca por placa ativa e, se encontrar, inicia a simulação de cobrança
 */
async function searchAndSelectTicketByPlate(plate) {
    try {
        const response = await fetch('/api/tickets/active');
        const tickets = await response.json();
        
        // Busca placa exata
        const found = tickets.find(t => t.plate.toUpperCase() === plate.toUpperCase());
        
        if (!found) {
            alert(`Nenhum veículo ativo encontrado com a placa: ${plate}`);
            return;
        }
        
        // Carrega o checkout dele
        loadCheckoutTicket(found.id);
        
    } catch (err) {
        console.error('Erro ao buscar placa:', err);
    }
}

/**
 * Limpa e esconde o painel de cobrança e exibe o placeholder informativo
 */
function resetCheckoutPanel() {
    document.getElementById('checkout-ticket-id').value = '';
    document.getElementById('checkout-val-plate').innerText = '-';
    document.getElementById('checkout-val-type').innerText = '-';
    document.getElementById('checkout-val-entry').innerText = '-';
    document.getElementById('checkout-val-duration').innerText = '-';
    document.getElementById('checkout-val-fee').innerText = 'R$ 0,00';
    
    checkoutDetailsContainer.classList.add('hidden');
    checkoutPlaceholder.classList.remove('hidden');
}

/**
 * Filtra a tabela de veículos ativos em tempo real com base no texto
 */
function filterActiveTable(query) {
    const rows = document.querySelectorAll('#active-list-body tr');
    let visibleCount = 0;
    
    rows.forEach(row => {
        const plate = row.getAttribute('data-plate');
        if (plate.includes(query)) {
            row.style.display = '';
            visibleCount++;
        } else {
            row.style.display = 'none';
        }
    });
    
    // Mostra/oculta empty state se a busca não retornar nada
    const emptyState = document.getElementById('active-list-empty');
    if (visibleCount === 0 && rows.length > 0) {
        emptyState.classList.remove('hidden');
        emptyState.querySelector('p').innerText = 'Nenhum resultado encontrado.';
    } else if (rows.length > 0) {
        emptyState.classList.add('hidden');
    }
}

/**
 * Exibe o Modal simulando o comprovante térmico do estacionamento (Ticket)
 */
function showTicketModal(ticket) {
    const formattedId = String(ticket.id).padStart(4, '0');
    
    document.getElementById('modal-ticket-id').innerText = formattedId;
    document.getElementById('modal-ticket-plate').innerText = ticket.plate;
    document.getElementById('modal-ticket-type').innerText = ticket.vehicle_type === 'car' ? 'CARRO' : 'MOTO';
    
    const entryTimeStr = new Date(ticket.entry_time).toLocaleString('pt-BR');
    document.getElementById('modal-ticket-time').innerText = entryTimeStr;
    
    // Simulação do texto do código de barras
    document.getElementById('modal-ticket-barcode-val').innerText = `*PF${formattedId}*`;
    
    // Mostra o Modal de Overlay
    document.getElementById('ticket-modal').classList.remove('hidden');
}
